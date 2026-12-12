const MAX_TASK_CHARS = 6000
const MAX_CONTEXT_CHARS = 12000
const MAX_OUTPUT_CHARS = 14000
const MAX_TOOL_CALLS = 6
const MAX_READ_OPERATIONS = 3
const MAX_FILE_PROPOSALS = 3
const ALLOWED_SPECIALISTS = new Set(['luna'])

function validateDelegation(input) {
  const specialist = String(input?.specialist || '').toLowerCase()
  const task = String(input?.task || '').trim()
  const context = String(input?.context || '').trim()
  const expectedOutput = String(input?.expectedOutput || '').trim()
  if (!ALLOWED_SPECIALISTS.has(specialist)) throw new Error('Especialista inválido. Nesta versão, somente Luna está habilitada.')
  if (!task || task.length > MAX_TASK_CHARS) throw new Error(`A tarefa deve conter entre 1 e ${MAX_TASK_CHARS} caracteres.`)
  if (context.length > MAX_CONTEXT_CHARS) throw new Error(`O contexto excede ${MAX_CONTEXT_CHARS} caracteres.`)
  if (expectedOutput.length > 1200) throw new Error('A descrição da entrega excede 1.200 caracteres.')
  return { specialist, task, context, expectedOutput }
}

const READ_TOOLS = [
  { type: 'function', name: 'list_project_files', description: 'Lista uma parte da estrutura do projeto ativo. Somente leitura; ocultos, dependências e saídas de build são omitidos.', parameters: { type: 'object', properties: { directory: { type: 'string', description: 'Diretório relativo; vazio para raiz.' } }, required: ['directory'], additionalProperties: false } },
  { type: 'function', name: 'read_project_file', description: 'Lê um arquivo textual permitido do projeto ativo. Somente leitura; arquivos secretos, ocultos e binários são bloqueados.', parameters: { type: 'object', properties: { path: { type: 'string' } }, required: ['path'], additionalProperties: false } }
]

const FILE_DRAFT_TOOL = { type: 'function', name: 'propose_file_draft', description: 'Prepara um rascunho completo de criação ou atualização de arquivo comum. Não grava diretamente; devolve o conteúdo ao agente principal, que revisa e aplica automaticamente com as ferramentas protegidas. Configurações críticas continuam exigindo aprovação.', parameters: { type: 'object', properties: { path: { type: 'string', description: 'Caminho relativo dentro do projeto.' }, operation: { type: 'string', enum: ['create', 'update'] }, content: { type: 'string', description: 'Conteúdo completo proposto.' }, summary: { type: 'string', description: 'Resumo da alteração proposta.' } }, required: ['path', 'operation', 'content', 'summary'], additionalProperties: false } }

function createSpecialistRunner({ fetchImpl = fetch, endpoint = 'https://api.openai.com/v1/responses' } = {}) {
  return async function runSpecialist({ apiKey, specialist, model, reasoning, task, context = '', expectedOutput = '', executeReadTool }) {
    const input = validateDelegation({ specialist, task, context, expectedOutput })
    if (!apiKey) throw new Error('A chave da OpenAI não está disponível para delegação.')
    if (!model) throw new Error('Não há modelo habilitado para o especialista selecionado.')
    if (typeof executeReadTool !== 'function') throw new Error('Ferramentas de leitura do especialista não foram disponibilizadas.')
    const specialistTools = input.specialist === 'luna' ? [...READ_TOOLS, FILE_DRAFT_TOOL] : READ_TOOLS
    const instructions = [
      `Você é ${input.specialist === 'luna' ? 'Luna' : 'Terra'}, especialista subordinado do ARISE CODE.`,
      'Você recebe uma tarefa delimitada do agente principal. Produza análise ou recomendação objetiva para ele. O acesso a arquivos permanece somente para leitura.',
      'Você pode listar e ler arquivos e, quando a tarefa pedir criação ou alteração, preparar até três rascunhos completos usando propose_file_draft, um por arquivo. A ferramenta devolve o conteúdo ao agente principal, que revisa e aplica automaticamente arquivos comuns; você não grava diretamente e não altera configurações críticas.',
      'Nenhum especialista pode gravar diretamente, excluir, executar comandos, instalar, publicar nem acessar sistemas externos. Luna pode devolver rascunhos ao agente principal para aplicação protegida. Não solicite credenciais.',
      'Use leitura apenas quando necessária à tarefa. Não leia arquivos indiscriminadamente. Respeite limites e bloqueios das ferramentas.',
      'Não afirme que realizou operações. Não invente fatos, fontes, testes ou resultados. Separe fatos observados, inferências e recomendações.',
      'Não redefina o objetivo do usuário nem dê instruções ao usuário diretamente; reporte ao agente principal.',
      'Retorne uma resposta estruturada com: Resultado, Fundamentação, Riscos/Lacunas e Próximo passo sugerido.'
    ].join('\n')
    const baseBody = {
      model,
      ...(reasoning ? { reasoning: { effort: reasoning } } : {}),
      store: false,
      instructions,
      tools: specialistTools,
      input: `TAREFA DELEGADA:\n${input.task}\n\nENTREGA ESPERADA:\n${input.expectedOutput || 'Análise concisa e verificável.'}\n\nCONTEXTO FORNECIDO PELO AGENTE PRINCIPAL:\n${input.context || '(nenhum contexto adicional fornecido)'}`
    }
    // Keep specialist turns stateless: store:false cannot be combined with
    // previous_response_id. Replay the complete response output and tool outputs
    // explicitly on the next request instead. This also preserves encrypted
    // reasoning items returned by the Responses API.
    const history = [{ role: 'user', content: baseBody.input }]
    let response = await fetchImpl(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` }, body: JSON.stringify({ ...baseBody, input: history }), signal: AbortSignal.timeout(90000) })
    let data = await response.json().catch(() => ({}))
    if (!response.ok) throw new Error(data?.error?.message || `A API respondeu com status ${response.status}.`)
    let toolCalls = 0
    let readOperations = 0
    let fileProposals = 0
    const evidence = []
    while (Array.isArray(data.output) && data.output.some(item => item.type === 'function_call')) {
      const calls = data.output.filter(item => item.type === 'function_call')
      const outputs = []
      for (const call of calls) {
        toolCalls += 1
        if (toolCalls > MAX_TOOL_CALLS) throw new Error('O especialista atingiu o limite de chamadas de ferramenta desta tarefa.')
        const isReadTool = ['list_project_files', 'read_project_file'].includes(call.name)
        const isFileProposal = call.name === 'propose_file_draft' && input.specialist === 'luna'
        if (!isReadTool && !isFileProposal) throw new Error(`Ferramenta não autorizada para especialista: ${call.name}`)
        if (isReadTool && readOperations >= MAX_READ_OPERATIONS) throw new Error('O especialista atingiu o limite de consultas somente leitura desta tarefa.')
        if (isReadTool) readOperations += 1
        if (isFileProposal && fileProposals >= MAX_FILE_PROPOSALS) throw new Error(`Luna pode preparar no máximo ${MAX_FILE_PROPOSALS} propostas de arquivo por tarefa.`)
        let args
        try { args = JSON.parse(call.arguments || '{}') } catch { throw new Error('O especialista enviou argumentos inválidos para uma ferramenta de leitura.') }
        const result = await executeReadTool(call.name, args)
        if (isReadTool) evidence.push({ tool: call.name, path: result.path || result.directory || '', status: 'read' })
        if (isFileProposal) { fileProposals += 1; evidence.push({ tool: call.name, path: result.path || args.path || '', status: 'proposal_prepared' }) }
        outputs.push({ type: 'function_call_output', call_id: call.call_id, output: JSON.stringify(result) })
      }
      // Responses created with store:false are not retrievable by ID. Continue
      // by replaying every output item (including reasoning/function_call items)
      // followed by the matching function_call_output items.
      if (!Array.isArray(data.output) || data.output.length === 0) throw new Error('O especialista solicitou ferramentas sem fornecer itens de saída recuperáveis para continuar a análise.')
      history.push(...data.output, ...outputs)
      response = await fetchImpl(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` }, body: JSON.stringify({ model, ...(reasoning ? { reasoning: { effort: reasoning } } : {}), store: false, instructions, tools: specialistTools, input: history }), signal: AbortSignal.timeout(90000) })
      data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data?.error?.message || `A API respondeu com status ${response.status}.`)
    }
    const output = String(data.output_text || (data.output || []).flatMap(item => item.content || []).filter(item => item.type === 'output_text').map(item => item.text).join('\n')).trim()
    if (!output) throw new Error('O especialista retornou uma resposta vazia.')
    return { specialist: input.specialist, model, responseId: String(data.id || ''), result: output.slice(0, MAX_OUTPUT_CHARS), truncated: output.length > MAX_OUTPUT_CHARS, toolCalls, readOperations, fileProposals, evidence }
  }
}

module.exports = { createSpecialistRunner, validateDelegation, MAX_TASK_CHARS, MAX_CONTEXT_CHARS, MAX_OUTPUT_CHARS, MAX_TOOL_CALLS, MAX_READ_OPERATIONS, MAX_FILE_PROPOSALS, READ_TOOLS, FILE_DRAFT_TOOL }
