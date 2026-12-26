// Writes the parts of Three.js that the kart race uses to public/games/vendor/three.js.
// Run `npm run games:three` after changing the list or the three version.
import { build } from 'esbuild'

const core = [
  'AdditiveBlending', 'BackSide', 'BoxGeometry', 'BufferAttribute', 'BufferGeometry', 'CanvasTexture', 'CircleGeometry',
  'Color', 'ConeGeometry', 'CylinderGeometry', 'DirectionalLight', 'DoubleSide', 'DynamicDrawUsage', 'Fog', 'Group',
  'HemisphereLight', 'InstancedMesh', 'LineBasicMaterial', 'LineSegments', 'Mesh', 'MeshBasicMaterial',
  'MeshStandardMaterial', 'Object3D', 'PerspectiveCamera', 'PlaneGeometry', 'Points', 'RepeatWrapping', 'SRGBColorSpace',
  'Scene', 'ShaderMaterial', 'SphereGeometry', 'Sprite', 'SpriteMaterial', 'Vector2', 'Vector3', 'WebGLRenderer',
]

await build({
  stdin: {
    contents: `
      export { ${core.join(', ')} } from 'three'
      export { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
      export { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
      export { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
      export { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
    `,
    resolveDir: process.cwd(),
  },
  bundle: true,
  minify: true,
  format: 'esm',
  legalComments: 'inline',
  banner: { js: '/* Three.js, MIT License, Copyright 2010-2026 three.js authors. Built by scripts/bundle-three.mjs. */' },
  outfile: 'public/games/vendor/three.js',
})
