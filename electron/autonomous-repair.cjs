'use strict'

const MAX_AUTONOMOUS_REPAIR_CONTINUATIONS = 2

const FAILURE_PATTERN = /\b(?:falha|falhou|erro|errou|não consegui|nao consegui|não foi possível|nao foi possivel|não concluiu|nao concluiu|bloqueado|bloqueada|failed|failure|error|unable to|could not|couldn't)\b/i
const VERIFIED_COMPLETION_PATTERN = /(?:\b(?:npm\s+test|testes?|build|renderiza[cç][aã]o|arquivo|corre[cç][aã]o|resultado)\b[^.\n]{0,100}\b(?:passou|passaram|aprovado|aprovados|verificado|verificada|validado|validada|confirmado|confirmada|criado|criada|existe|conclu[ií]do|conclu[ií]da)\b|\b(?:corrigido|corrigida|resolvido|resolvida)\b[^.\n]{0,80}\b(?:testado|testada|validado|validada|verificado|verificada|passou|passaram)\b|\b(?:verified|validated|passed|completed successfully|fixed and tested|resolved and tested)\b)/i
const HUMAN_BLOCKER_PATTERN = /(?:aguardando\s+(?:sua\s+)?aprova[cç][aã]o|precisa\s+(?:de\s+)?(?:sua\s+)?aprova[cç][aã]o|requer\s+aprova[cç][aã]o|permiss[aã]o\s+(?:de\s+)?(?:escrita|acesso)\s+(?:ausente|necess[aá]ria)|modo\s+somente\s+leitura|restri[cç][aã]o\s+de\s+seguran[cç]a|a[cç][aã]o\s+irrevers[ií]vel|approval\s+required|permission\s+denied|requires\s+user\s+approval)/i
const DIAGNOSIS_ONLY_PATTERN = /(?:\b(?:apenas|somente|s[oó])\s+(?:diagnosticar|analisar|inspecionar|identificar|relatar|produzir\s+relat[oó]rio)\b|\bsem\s+(?:corrigir|alterar|modificar|editar|aplicar)\b|\bn[aã]o\s+(?:corrija|altere|modifique|edite|aplique)\b)/i

function shouldContinueAutonomousRepair({ mode, workflowPlanning = false, request = '', outputText = '', failedToolAttempts = [], continuationCount = 0 } = {}) {
  if (mode !== 'code' || workflowPlanning) return false
  if (!Array.isArray(failedToolAttempts) || failedToolAttempts.length === 0) return false
  if (continuationCount >= MAX_AUTONOMOUS_REPAIR_CONTINUATIONS) return false
  if (DIAGNOSIS_ONLY_PATTERN.test(String(request || ''))) return false

  const text = String(outputText || '').trim()
  if (HUMAN_BLOCKER_PATTERN.test(text)) return false
  if (VERIFIED_COMPLETION_PATTERN.test(text)) return false
  return text.length === 0 || FAILURE_PATTERN.test(text)
}

function buildAutonomousRepairContinuation({ attempt = 1, maxAttempts = MAX_AUTONOMOUS_REPAIR_CONTINUATIONS, failures = [] } = {}) {
  const recent = (Array.isArray(failures) ? failures : []).slice(-4).map(item => ({
    tool: String(item?.tool || 'ferramenta desconhecida').slice(0, 100),
    error: String(item?.error || 'erro não detalhado').slice(0, 500)
  }))
  return [
    `CONTINUAÇÃO DE REPARO AUTÔNOMO (${attempt}/${maxAttempts})`,
    'A resposta anterior terminou com uma falha sem resolução verificável. Não finalize ainda: continue a tarefa original usando as ferramentas disponíveis.',
    'Releia os erros abaixo e o estado atual. Identifique a causa provável, escolha uma alternativa materialmente diferente e execute a próxima etapa. Não repita a mesma chamada com os mesmos argumentos nem reaplique o mesmo patch que falhou.',
    'Se for necessário corrigir arquivos, faça a menor alteração comum e reversível dentro do escopo autorizado, preservando backups e hashes. Não contorne permissões e não altere configurações críticas, dependências, arquivos protegidos ou execute ações externas sem aprovação específica.',
    'Depois da correção, execute o teste mais relevante e verifique a evidência real. Se o teste falhar, leia o novo erro e tente uma correção diferente enquanto houver tentativas disponíveis. Registre aprendizado somente após validação objetiva.',
    'Se houver um bloqueio real de permissão, aprovação ou segurança, pare e explique o bloqueio específico e as verificações já realizadas. Não invente sucesso.',
    `Falhas recentes: ${JSON.stringify(recent)}`
  ].join('\n\n')
}

module.exports = {
  MAX_AUTONOMOUS_REPAIR_CONTINUATIONS,
  shouldContinueAutonomousRepair,
  buildAutonomousRepairContinuation
}
