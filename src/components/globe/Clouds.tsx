import { useEffect, useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { ShaderMaterial, Vector3, Vector4 } from 'three';

import { cloudShift } from './cloudDrift';
import { loadEarthMaps, onEarthMaps } from './earthTextures';
import { frame } from './frame';

const MAX_OPACITY = 0.85;

const vertexShader = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorld;
  void main() {
    vUv = uv;
    vWorld = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const fragmentShader = /* glsl */ `
  uniform sampler2D uClouds;
  uniform vec4 uHas;
  uniform vec3 uSun, uCam;
  uniform float uShift, uOpacity;
  varying vec2 vUv;
  varying vec3 vWorld;

  void main() {
    if (uHas.z < 0.5) discard;
    // textureGrad with the unshifted UV's derivatives: no mip seam where U wraps.
    vec2 gx = dFdx(vUv), gy = dFdy(vUv);
    vec2 cuv = vec2(vUv.x + uShift, vUv.y);
    float a = textureGrad(uClouds, cuv, gx, gy).r;
    vec3 n = normalize(vWorld);
    // Relief: look a little way towards the sun. Thicker cloud there shades this point, so
    // the tops catch the light and the decks gain depth.
    vec3 east = normalize(vec3(n.z, 0.0, -n.x) + 1e-5);
    vec3 north = cross(n, east);
    vec2 toSun = vec2(dot(uSun, east), dot(uSun, north) * 2.0) * 0.0016;
    float up1 = textureGrad(uClouds, cuv + toSun, gx, gy).r;
    float up2 = textureGrad(uClouds, cuv + toSun * 2.6, gx, gy).r;
    float shade = 1.0 - 0.55 * smoothstep(0.02, 0.5, max(up1 - a, 0.0) + max(up2 - a, 0.0) * 0.6);
    // Thin edges break up instead of fading like fog.
    a = mix(a, smoothstep(0.05, 1.0, a), 0.6);
    vec3 v = normalize(uCam - vWorld);
    float mu = dot(n, uSun);
    // Lambert from the shared sun, a soft terminator, and a little forward scattering
    // (a silver lining) at the limb when the sun is behind the cloud.
    float lit = smoothstep(-0.12, 0.3, mu) * (0.55 + 0.45 * max(mu, 0.0));
    float forward = pow(max(dot(-v, uSun), 0.0), 6.0) * pow(clamp(1.0 - dot(n, v), 0.0, 1.0), 2.0);
    vec3 col = mix(vec3(0.5, 0.57, 0.7), vec3(0.97, 0.975, 1.0), shade) * min(0.86, lit + forward * 0.35);
    // Feather the silhouette so the shell has no hard edge at the limb.
    float edge = smoothstep(0.0, 0.18, dot(n, v));
    gl_FragColor = vec4(col, a * uOpacity * edge);
  }
`;

/**
 * The cloud shell, 0.6% of a radius above the surface. Full opacity above altitude 1.0,
 * gone by 0.15, so it never covers the port dioramas. It writes no depth and draws before
 * the arcs, markers and pillars, which always sit on top of it.
 */
export function Clouds() {
  const gl = useThree((s) => s.gl);
  const material = useMemo(
    () =>
      new ShaderMaterial({
        uniforms: {
          uClouds: { value: null },
          uHas: { value: new Vector4() },
          uSun: { value: new Vector3() },
          uCam: { value: new Vector3() },
          uShift: { value: 0 },
          uOpacity: { value: 0 },
        },
        vertexShader,
        fragmentShader,
        transparent: true,
        depthWrite: false,
      }),
    [],
  );

  useEffect(() => {
    const maps = loadEarthMaps(gl);
    const bind = () => {
      material.uniforms.uClouds.value = maps.clouds;
      (material.uniforms.uHas.value as Vector4).set(0, 0, maps.clouds ? 1 : 0, 0);
    };
    bind();
    const off = onEarthMaps(bind);
    return () => {
      off();
      material.dispose();
    };
  }, [gl, material]);

  useFrame(({ camera }) => {
    const u = material.uniforms;
    (u.uSun.value as Vector3).copy(frame.sunDir);
    camera.getWorldPosition(u.uCam.value as Vector3);
    u.uShift.value = cloudShift();
    u.uOpacity.value = MAX_OPACITY * frame.lod.clouds;
  });

  return (
    <mesh material={material} raycast={() => null} renderOrder={-2}>
      <sphereGeometry args={[1.006, 128, 96]} />
    </mesh>
  );
}
