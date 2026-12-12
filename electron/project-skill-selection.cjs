'use strict'

function setProjectSkill(projects, projectId, skillId, availableSkillIds) {
  if (!Array.isArray(projects)) throw new Error('Lista de projetos inválida.')
  const id = String(projectId || '')
  const skill = String(skillId || '').trim()
  if (!id || !skill) throw new Error('Projeto e Skill são obrigatórios.')
  if (!Array.isArray(availableSkillIds) || !availableSkillIds.includes(skill)) {
    throw new Error('Skill não encontrada ou indisponível. Consulte list_project_skills.')
  }
  const index = projects.findIndex(project => project.id === id)
  if (index < 0) throw new Error('Projeto atual não encontrado; a seleção não foi salva.')
  return projects.map((project, position) => position === index
    ? { ...project, selectedSkillId: skill, updated: 'Agora' }
    : project)
}

module.exports = { setProjectSkill }
