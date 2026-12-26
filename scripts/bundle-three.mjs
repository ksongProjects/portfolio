// Writes the parts of Three.js that the kart race and Gladiator use to public/games/vendor/three.js.
// Run `npm run games:three` after changing the list or the three version.
import { build } from 'esbuild'

const core = [
  'ACESFilmicToneMapping', 'AdditiveBlending', 'AnimationMixer', 'BackSide', 'Box3', 'BoxGeometry', 'BufferAttribute', 'BufferGeometry',
  'CanvasTexture', 'CapsuleGeometry', 'CircleGeometry', 'Color', 'ConeGeometry', 'CylinderGeometry', 'DirectionalLight', 'DoubleSide',
  'DynamicDrawUsage', 'ExtrudeGeometry', 'Fog', 'Group', 'HalfFloatType', 'HemisphereLight', 'InstancedBufferAttribute', 'InstancedMesh',
  'LatheGeometry', 'LineBasicMaterial', 'LineSegments', 'LoopOnce', 'Matrix4', 'Mesh', 'MeshBasicMaterial', 'MeshStandardMaterial',
  'Object3D', 'PCFShadowMap', 'PMREMGenerator', 'Path', 'PerspectiveCamera', 'PlaneGeometry', 'PointLight', 'Points', 'Quaternion',
  'RepeatWrapping', 'SRGBColorSpace', 'Scene', 'ShaderMaterial', 'Shape', 'SphereGeometry', 'Sprite', 'SpriteMaterial', 'TorusGeometry',
  'Vector2', 'Vector3', 'WebGLRenderTarget', 'WebGLRenderer',
]

await build({
  stdin: {
    contents: `
      export { ${core.join(', ')} } from 'three'
      export { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
      export { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
      export { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
      export { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
      export { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
      export { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
      export { clone as cloneModel } from 'three/examples/jsm/utils/SkeletonUtils.js'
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
