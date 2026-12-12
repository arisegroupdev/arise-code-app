window.__RENDER_READY__ = false;
window.__RENDER_ERROR__ = null;

function queryNumber(name, fallback) {
  const value = Number(new URLSearchParams(location.search).get(name));
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

async function run() {
  const params = new URLSearchParams(location.search);
  const frame = (params.get('frame') || '000').replace(/\D/g, '').padStart(3, '0');
  const width = queryNumber('width', 1080);
  const height = queryNumber('height', 1920);

  // Import dinâmico: falhas no carregamento do Three.js agora caem no catch
  // e são reportadas ao processo Electron, em vez de causar timeout silencioso.
  const THREE = await import('three');
  const moduleUrl = `/src/frames/frame-${frame}.js`;
  const frameModule = await import(moduleUrl);

  if (typeof frameModule.buildFrame !== 'function') {
    throw new Error(`Frame ${frame} não exporta buildFrame(THREE, viewport).`);
  }

  const built = frameModule.buildFrame(THREE, { width, height });
  if (!built || !built.scene || !built.camera) {
    throw new Error(`Frame ${frame} não retornou scene e camera.`);
  }

  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: false,
    preserveDrawingBuffer: true,
    powerPreference: 'high-performance'
  });

  renderer.setPixelRatio(1);
  renderer.setSize(width, height, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.domElement.style.width = `${width}px`;
  renderer.domElement.style.height = `${height}px`;
  document.body.appendChild(renderer.domElement);

  built.camera.aspect = width / height;
  built.camera.updateProjectionMatrix();

  renderer.render(built.scene, built.camera);
  await new Promise(resolve => setTimeout(resolve, 50));
  renderer.render(built.scene, built.camera);

  window.__RENDER_READY__ = true;
}

run().catch(error => {
  window.__RENDER_ERROR__ = error && (error.stack || error.message) || String(error);
  document.body.innerHTML = `<pre id="error">${String(window.__RENDER_ERROR__).replace(/[&<>]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]))}</pre>`;
});
