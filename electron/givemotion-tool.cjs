"use strict"

const fs = require('node:fs/promises')
const path = require('node:path')
const { spawnSync } = require('node:child_process')
const { npmCliInvocation } = require('./hidden-process.cjs')

const VERSION = '0.1.5'
function safeRelative(value, fallback='') {
  const rel=String(value||fallback).replace(/\\/g,'/')
  if (!rel || rel.startsWith('/') || /^[a-zA-Z]:/.test(rel) || rel.split('/').some(p=>p==='..' || p==='')) throw new Error('Caminho relativo inválido.')
  return rel
}
function inside(base, rel) {
  const target=path.resolve(base,rel)
  if (target!==base && !target.startsWith(base+path.sep)) throw new Error('Caminho fora da pasta do motor bloqueado.')
  return target
}
class GivemotionTool {
  constructor({ toolsRoot, projectRoot, runProcess }) { this.toolsRoot=path.resolve(toolsRoot); this.projectRoot=projectRoot; this.runProcess=runProcess }
  get installRoot(){ return path.join(this.toolsRoot,'givemotion') }
  async status(){
    const packageFile=path.join(this.installRoot,'node_modules','givemotion','package.json')
    let pkg=null; try{pkg=JSON.parse(await fs.readFile(packageFile,'utf8'))}catch{}
    const ffmpeg=spawnSync(process.platform==='win32'?'where':'which',['ffmpeg'],{encoding:'utf8',timeout:5000,windowsHide:true})
    return {id:'givemotion',name:'givemotion',version:pkg?.version||null,installed:Boolean(pkg),expectedVersion:VERSION,ffmpegAvailable:ffmpeg.status===0,installRoot:this.installRoot,license:'MIT',note:pkg?'Motor local instalado.':'Motor ainda não instalado; a instalação baixa o pacote npm oficial.'}
  }
  async install(){
    await fs.mkdir(this.installRoot,{recursive:true})
    const args=['install','--prefix',this.installRoot,'--no-save','--no-audit','--no-fund',`givemotion@${VERSION}`]
    const inv=process.platform==='win32'?npmCliInvocation(args):{command:'npm',args}
    const result=await this.runProcess({executable:inv.command,args:inv.args,cwd:this.installRoot,timeoutMs:300000,maxOutput:50000,env:inv.env||process.env})
    if(!result.success) throw new Error(`Instalação do givemotion falhou (exit ${result.exitCode??'timeout'}). ${String(result.stderr||result.stdout||'').slice(-3000)}`)
    const status=await this.status()
    if(!status.installed) throw new Error('npm terminou, mas o package.json do givemotion não foi encontrado após a instalação.')
    return {installed:true,version:status.version,installRoot:this.installRoot,stdout:result.stdout,stderr:result.stderr}
  }
  async executable(){
    const pkgPath=path.join(this.installRoot,'node_modules','givemotion','package.json')
    const pkg=JSON.parse(await fs.readFile(pkgPath,'utf8'))
    const bin=typeof pkg.bin==='string'?pkg.bin:(pkg.bin?.givemotion||Object.values(pkg.bin||{})[0])
    if(!bin) throw new Error('O pacote instalado não declara executável givemotion.')
    const target=path.resolve(path.dirname(pkgPath),bin)
    const base=path.resolve(path.dirname(pkgPath))
    if(target!==base&&!target.startsWith(base+path.sep)) throw new Error('Executável do pacote fora do diretório esperado.')
    await fs.access(target)
    return target
  }
  async run({projectId,action,file='',output='',compare='',name='video',quality='standard'}){
    const root=path.resolve(await this.projectRoot(String(projectId)))
    const work=path.join(root,'video-production','givemotion')
    await fs.mkdir(work,{recursive:true})
    const exe=await this.executable()
    const allowed=new Set(['doctor','install','check','snapshot','review','render','still','blocks','analyze'])
    if(!allowed.has(action)) throw new Error('Ação givemotion não permitida.')
    let args=[action]
    if(action==='doctor'||action==='install'||action==='blocks'){}
    else {
      const rel=safeRelative(file)
      const target=inside(work,rel)
      await fs.access(target)
      args.push(target)
      if(action==='render'){
        const outRel=safeRelative(output||'out/video.mp4')
        const out=inside(work,outRel)
        await fs.mkdir(path.dirname(out),{recursive:true})
        args.push('-o',out,'--quality',['draft','standard','high','max'].includes(quality)?quality:'standard')
      }
      if(action==='still') args.push('-o',inside(work,'out/still.png'))
      if(action==='analyze' && compare){
        const compareRel=safeRelative(compare)
        const compareTarget=inside(work,compareRel)
        await fs.access(compareTarget)
        args.push('--compare',compareTarget)
      }
    }
    const result=await this.runProcess({executable:process.execPath,args:[exe,...args],cwd:work,timeoutMs:action==='render'?900000:(action==='review'||action==='analyze')?240000:90000,maxOutput:60000,env:process.env})
    return {...result,action,workingDirectory:work,output:action==='render'?path.relative(root,inside(work,safeRelative(output||'out/video.mp4'))).split(path.sep).join('/'):null}
  }
  async init({projectId,name='video'}){
    const slug=String(name||'video').toLowerCase().replace(/[^a-z0-9_-]+/g,'-').replace(/^-+|-+$/g,'').slice(0,48)||'video'
    const root=path.resolve(await this.projectRoot(String(projectId)))
    const parent=path.join(root,'video-production','givemotion')
    const target=path.join(parent,slug)
    if(!target.startsWith(parent+path.sep)) throw new Error('Pasta de inicialização inválida.')
    const existing=await fs.stat(target).catch(()=>null)
    if(existing) throw new Error(`A pasta ${path.relative(root,target)} já existe; não será sobrescrita.`)
    await fs.mkdir(parent,{recursive:true})
    const exe=await this.executable()
    const result=await this.runProcess({executable:process.execPath,args:[exe,'init',target],cwd:parent,timeoutMs:120000,maxOutput:40000,env:process.env})
    if(!result.success) throw new Error(`givemotion init falhou. ${String(result.stderr||result.stdout||'').slice(-3000)}`)
    const entries=await fs.readdir(target).catch(()=>[])
    if(!entries.length) throw new Error('givemotion init retornou sucesso, mas a pasta inicializada está vazia.')
    return {initialized:true,path:path.relative(root,target).split(path.sep).join('/'),entries,stdout:result.stdout}
  }
}
module.exports={GivemotionTool,VERSION}
