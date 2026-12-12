---
name: img2threejs
description: Reconstruct reference images as detailed, code-only procedural Three.js models through staged analysis, geometry passes, local previews and visual correction. Use for ARISE THREE.
license: Apache-2.0
version: 2.0.1
---

# img2threejs — ARISE THREE integration

This is the ARISE CODE integration of the upstream img2threejs skill (Apache-2.0). The full upstream source and contracts are retained in this skill folder; `docs/UPSTREAM-SKILL.md` is the original router. Follow its named references and `grimoire/` contracts as needed.

## Goal

Create an inspectable, code-generated Three.js model from the user's reference image or text description. Aim for the highest visual similarity supported by the evidence. Do not claim exactness from a single view; state what is inferred or hidden.

**Do not repeat the old failure:** complex characters and detailed objects must not be built as a pile of spheres, cones and cylinders. Use proper custom BufferGeometry, profile/sweep/subdivision/SDF or other topology-aware geometry, layered materials, and named components. Primitives are appropriate for simple props, blockout and parts whose actual shape is primitive.

## ARISE THREE workflow

1. Read the current project and available reference attachments. Do not ask the user to re-upload or repeat information already present.
2. If the task has no gallery/project name, ask once for the name before creating the gallery. If a name is already given, proceed.
3. Create a project-local gallery under `threejs/<safe-gallery-slug>/`. Preserve the reference in `reference/` when it is already available as a project attachment; never overwrite it.
4. Read `forge/next.py` and `forge/state.py` usage plus `grimoire/intake/image_analysis.md`, `grimoire/intake/validation_rubric.md`, `grimoire/intake/quality_contract.md`, and the relevant character/object contracts. Initialize the local state file and obey its next-step/hard-stop output. Do not bypass gates or fabricate evidence.
5. Analyze the reference before writing geometry: overall silhouette, proportions, camera/view, pose, macro/meso/micro features, material zones, palette, lighting and hidden/uncertain regions. Record a structured assessment and quality contract.
6. Write a component tree and a detailed sculpt spec. Lock identity-defining proportions and landmark positions before detail work.
7. Build in passes: blockout → structure → form → surface/material → lighting/camera → optimization. Use named groups and reusable component factories. Avoid one giant anonymous mesh.
8. Render using the ARISE THREE preview tool when available. The preview HTML must import `three` and set `window.__ARISE_THREE_READY__ = true` after the scene is fully created and the first render is complete. The tool injects the local Three.js import map; do not use a CDN or remote assets.
9. Compare the rendered pixels with the original reference. The preview tool returns the PNG as visual input to the model. Identify the largest visible mismatches, make a targeted change, render again, and repeat. Change one major cause at a time. Do not say a preview was rendered unless the tool confirms it.
10. Save every preview, assessment, spec, correction log and final source under the gallery. Maintain `gallery.json` with status, source reference, output paths, pass count and remaining limitations. Keep the original input unchanged.
11. Save useful reusable learning in the project's `threejs/knowledge/` (successful geometry patterns, measured constraints, correction lessons). Do not silently modify this skill or global system prompt. Skill/master-prompt self-improvement requires a separate reviewed/versioned change with rollback.
12. Deliver the final model source, preview PNG and concise fidelity report. If the preview tool or local Three.js is unavailable, report that honestly and leave the source ready to render; never substitute a fake render.

## Local tool and file rules

- Use the normal project file tools for creating/updating text source. Read a file before updating it; keep changes within the active project.
- `run_arise_three_preview` is available only in ARISE THREE mode. It renders a project HTML file in a local isolated Electron window, blocks HTTP/HTTPS requests, and returns the PNG to visual input. Use it for each preview.
- Use the local Three.js module supplied by the ARISE THREE installation. No CDN, external API, remote model, downloaded mesh, or hidden asset pack.
- The renderer only runs HTML/JS in the active project. Keep the scene source self-contained or use local relative modules.
- Use bounded correction cycles. If two consecutive targeted changes do not improve the mismatch, record the remaining gap and stop chasing it.
- Never use the reference image itself as a plane, sprite, background, texture or projection in the reconstructed scene.
- Keep geometry, materials and camera deterministic so the same source produces the same preview.
- The output should be real 3D geometry, not a 2D illustration. Provide orbit/inspection controls when useful, but the final preview must show a deliberate composition.

## Required evidence

For every completed gallery, keep:
- `assessment.json`
- `quality-contract.json`
- `sculpt-spec.json`
- `model.html` and any local source modules
- `renders/preview-###.png`
- `corrections.md`
- `gallery.json`

A pass is not complete because code was written. It is complete only after a successful render and a visual check. Distinguish measured values, inferred values and authored details.
