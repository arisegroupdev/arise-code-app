function assessRecordIntegrity(record) {
  const type = String(record?.type || '')
  const status = String(record?.status || '')
  const classification = String(record?.classification || 'legacy_unclassified')
  const confidence = String(record?.confidence || 'unknown')
  const text = `${record?.title || ''} ${record?.content || ''}`.toLocaleLowerCase('pt-BR')
  const testOrDraft = /\bteste?\b|\btestes\b|aguardar\s+(?:a\s+)?aprova[cç][aã]o|hip[oó]tese|\binfer[eê]ncia\b|rascunho|apenas\s+para\s+validar|exemplo\s+de\s+teste/i.test(text)
  const reasons = []
  if (type !== 'decision') reasons.push('registro não é do tipo decision')
  if (status !== 'approved') reasons.push('registro não está aprovado')
  if (classification !== 'approved_decision') reasons.push(`classificação ${classification} não comprova decisão oficial`)
  if (!['confirmed', 'reported'].includes(confidence)) reasons.push(`confiança ${confidence} é insuficiente`)
  if (testOrDraft) reasons.push('conteúdo contém marcador de teste, hipótese ou aprovação pendente')
  const officialDecision = reasons.length === 0
  return { officialDecision, integrity: officialDecision ? 'confirmed' : 'ambiguous', integrityReasons: reasons }
}


module.exports = { assessRecordIntegrity }
