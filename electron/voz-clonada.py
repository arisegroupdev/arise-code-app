# v71a: voz clonada LOCAL (Chatterbox multilíngue, Resemble AI, licença MIT) — roda no computador, sem custo.
# Uso: python voz-clonada.py pedido.json
# pedido.json = { "referencia": "voz.wav", "idioma": "pt", "saida": "pasta", "linhas": [{"n": 1, "texto": "..."}],
#                 "emocao": 0.5, "cfg": 0.5 }
# Ou, para TROCAR A VOZ de uma gravação: { "referencia": "voz.wav", "converter": "gravacao.wav", "saida_arquivo": "saida.wav" }
# Imprime "PROGRESSO i/n" a cada frase e "PRONTO" no fim. Um .wav por linha: <saida>/<nn>.wav
import json, os, sys, time

def converter(pedido):
    # v71p: TROCAR A VOZ (fala → fala). Mantém o ritmo, as pausas e a entonação da gravação e troca só o timbre
    # pela voz guardada. Usa só o s3gen.pt que já veio com o modelo multilíngue (nada novo para baixar).
    import torch, numpy as np, librosa, soundfile as sf
    torch.set_num_threads(max(1, (os.cpu_count() or 2)))
    from huggingface_hub import snapshot_download
    from chatterbox.models.s3gen import S3Gen, S3GEN_SR
    from chatterbox.models.s3tokenizer import S3_SR
    from chatterbox.vc import ChatterboxVC
    t0 = time.time()
    pasta = snapshot_download(repo_id="ResembleAI/chatterbox", allow_patterns=["s3gen.pt"], local_files_only=True)
    s3 = S3Gen(); s3.load_state_dict(torch.load(os.path.join(pasta, "s3gen.pt"), map_location="cpu", weights_only=True)); s3.to("cpu").eval()
    vc = ChatterboxVC(s3, "cpu")
    vc.set_target_voice(pedido["referencia"])
    print(f"MODELO {time.time() - t0:.1f}s", flush=True)
    fonte, _ = librosa.load(pedido["converter"], sr=S3_SR)
    # pedaços de até ~12 s cortados nas pausas (áudio longo de uma vez pesa demais no processador)
    trechos = librosa.effects.split(fonte, top_db=35, frame_length=1024, hop_length=256)
    blocos, ini, fim = [], None, None
    for a, b in trechos:
        if ini is None: ini, fim = a, b
        elif (b - ini) > 12 * S3_SR: blocos.append((ini, fim)); ini, fim = a, b
        else: fim = b
    if ini is not None: blocos.append((ini, fim))
    if not blocos: raise RuntimeError("A gravação parece estar em silêncio.")
    saida, ultimo = [], 0
    for i, (a, b) in enumerate(blocos):
        a2, b2 = max(0, a - int(0.08 * S3_SR)), min(len(fonte), b + int(0.08 * S3_SR))
        if a2 > ultimo: saida.append(np.zeros(int((a2 - ultimo) / S3_SR * S3GEN_SR), dtype=np.float32))  # mantém as pausas
        tmp = pedido["saida_arquivo"] + f".parte{i}.wav"
        sf.write(tmp, fonte[a2:b2], S3_SR)
        wav = vc.generate(tmp).squeeze(0).numpy().astype(np.float32)
        os.remove(tmp)
        saida.append(wav); ultimo = b2
        print(f"PROGRESSO {i + 1}/{len(blocos)}", flush=True)
    sf.write(pedido["saida_arquivo"] + ".tmp.wav", np.concatenate(saida), S3GEN_SR)
    os.replace(pedido["saida_arquivo"] + ".tmp.wav", pedido["saida_arquivo"])
    print(f"PRONTO {time.time() - t0:.1f}s", flush=True)

def main():
    pedido = json.load(open(sys.argv[1], encoding="utf-8"))
    if pedido.get("converter"):
        return converter(pedido)
    import torch, torchaudio as ta
    torch.set_num_threads(max(1, (os.cpu_count() or 2)))
    _load = torch.load  # pesos salvos em placa de vídeo: abre no processador
    torch.load = lambda *a, **k: _load(*a, **{**k, "map_location": k.get("map_location") or torch.device("cpu")})
    from chatterbox.mtl_tts import ChatterboxMultilingualTTS
    t0 = time.time()
    model = ChatterboxMultilingualTTS.from_pretrained(device="cpu")
    print(f"MODELO {time.time() - t0:.1f}s", flush=True)
    os.makedirs(pedido["saida"], exist_ok=True)
    linhas = pedido["linhas"]
    for i, l in enumerate(linhas):
        dest = os.path.join(pedido["saida"], f"{int(l['n']):02d}.wav")
        if os.path.exists(dest) and pedido.get("reaproveitar"):
            print(f"PROGRESSO {i + 1}/{len(linhas)}", flush=True); continue
        wav = model.generate(l["texto"], language_id=pedido.get("idioma", "pt"), audio_prompt_path=pedido["referencia"],
                             exaggeration=float(pedido.get("emocao", 0.5)), cfg_weight=float(pedido.get("cfg", 0.5)))
        ta.save(dest + ".tmp.wav", wav, model.sr)
        os.replace(dest + ".tmp.wav", dest)
        print(f"PROGRESSO {i + 1}/{len(linhas)}", flush=True)
    print(f"PRONTO {time.time() - t0:.1f}s", flush=True)

if __name__ == "__main__":
    try:
        main()
    except Exception as e:
        print("ERRO " + str(e).replace("\n", " ")[:800], flush=True)
        sys.exit(1)
