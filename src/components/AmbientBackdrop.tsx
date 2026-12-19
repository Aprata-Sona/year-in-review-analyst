import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import type { SeasonKey } from '../types';
import { SEASONS } from '../lib/seasons';

interface AmbientBackdropProps {
  season: SeasonKey;
  isDark: boolean;
  boostRef: React.MutableRefObject<number>;
}

interface Particle2D {
  x: number;
  y: number;
  r: number;
  vx: number;
  vy: number;
  a: number;
  va: number;
  s: number;
  c: number;
}

function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export function AmbientBackdrop({ season, isDark, boostRef }: AmbientBackdropProps) {
  const glCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fxCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const seasonRef = useRef<SeasonKey>(season);
  const isDarkRef = useRef<boolean>(isDark);
  const applyThreeColorsRef = useRef<((colors: [string, string, string]) => void) | null>(null);
  const reseedFxRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    seasonRef.current = season;
    isDarkRef.current = isDark;
    const palette = isDark ? SEASONS[season].dark : SEASONS[season].light;
    applyThreeColorsRef.current?.(palette.three);
    reseedFxRef.current?.();
  }, [season, isDark]);

  // Three.js ambient wireframe sculpture + particle sphere
  useEffect(() => {
    const canvas = glCanvasRef.current;
    if (!canvas) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const isSoftwareGl = detectSoftwareGl();
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        alpha: true,
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 200);
    camera.position.z = 14;

    const initialPalette = isDarkRef.current
      ? SEASONS[seasonRef.current].dark.three
      : SEASONS[seasonRef.current].light.three;

    const particleCount = 1200;
    const geometry = new THREE.BufferGeometry();
    const positions = new Float32Array(particleCount * 3);
    const colors = new Float32Array(particleCount * 3);
    const tmpColor = new THREE.Color();

    for (let i = 0; i < particleCount; i++) {
      const r = 6 + Math.random() * 34;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
      positions[i * 3 + 2] = r * Math.cos(phi);
      tmpColor.set(initialPalette[i % 3]);
      colors[i * 3] = tmpColor.r;
      colors[i * 3 + 1] = tmpColor.g;
      colors[i * 3 + 2] = tmpColor.b;
    }

    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const pointsMat = new THREE.PointsMaterial({
      size: 0.14,
      vertexColors: true,
      transparent: true,
      opacity: 0.78,
    });
    const points = new THREE.Points(geometry, pointsMat);
    scene.add(points);

    const group = new THREE.Group();
    scene.add(group);

    const knotGeo = new THREE.TorusKnotGeometry(2.4, 0.6, 140, 20);
    const knotMat = new THREE.MeshBasicMaterial({
      color: initialPalette[0],
      wireframe: true,
      transparent: true,
      opacity: 0.34,
    });
    const knot = new THREE.Mesh(knotGeo, knotMat);
    group.add(knot);

    const icoGeo = new THREE.IcosahedronGeometry(1.3, 1);
    const icoMat = new THREE.MeshBasicMaterial({
      color: initialPalette[1],
      wireframe: true,
      transparent: true,
      opacity: 0.6,
    });
    const ico = new THREE.Mesh(icoGeo, icoMat);
    group.add(ico);

    const orbGeo = new THREE.SphereGeometry(0.28, 12, 12);
    const orbMats = initialPalette.map((hex) => new THREE.MeshBasicMaterial({ color: hex }));
    const orbs: THREE.Mesh[] = [];
    for (let i = 0; i < 12; i++) {
      const orb = new THREE.Mesh(orbGeo, orbMats[i % 3]);
      group.add(orb);
      orbs.push(orb);
    }

    applyThreeColorsRef.current = (nextColors: [string, string, string]) => {
      knotMat.color.set(nextColors[0]);
      icoMat.color.set(nextColors[1]);
      orbMats.forEach((m, i) => m.color.set(nextColors[i]));
      const attr = geometry.attributes.color as THREE.BufferAttribute;
      for (let i = 0; i < particleCount; i++) {
        tmpColor.set(nextColors[i % 3]);
        colors[i * 3] = tmpColor.r;
        colors[i * 3 + 1] = tmpColor.g;
        colors[i * 3 + 2] = tmpColor.b;
      }
      attr.needsUpdate = true;
    };

    let mx = 0;
    let my = 0;
    let elapsed = 0;
    let lastTs = performance.now();
    let frameId = 0;
    let timeoutId = 0;
    let disposed = false;

    const handlePointer = (e: PointerEvent) => {
      mx = e.clientX / window.innerWidth - 0.5;
      my = e.clientY / window.innerHeight - 0.5;
    };

    const fit = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      group.position.x = w > 1060 ? 7.4 : 0;
    };

    fit();
    window.addEventListener('resize', fit);
    window.addEventListener('pointermove', handlePointer, { passive: true });

    const scheduleAfterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) {
            if (sync) gl.deleteSync(sync);
            return;
          }
          const status = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
          if (status === gl.UNSIGNALED) {
            timeoutId = window.setTimeout(poll, 8);
          } else {
            if (sync) gl.deleteSync(sync);
            timeoutId = window.setTimeout(cb, 80);
          }
        };
        timeoutId = window.setTimeout(poll, 8);
      } else {
        timeoutId = window.setTimeout(cb, 100);
      }
    };

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min((now - lastTs) / 1000, 0.1);
      lastTs = now;

      if (!document.hidden) {
        elapsed += dt * 0.65;
        boostRef.current *= Math.pow(0.2, dt);
        const boost = boostRef.current;
        const baseScale = window.innerWidth > 1060 ? 1 : 0.62;
        const s = baseScale * (1 + boost * 0.11);

        knot.rotation.x = elapsed * 0.5;
        knot.rotation.y = elapsed * 0.7;
        ico.rotation.y = -elapsed * 1.15;
        ico.rotation.x = elapsed * 0.4;
        group.scale.setScalar(s);

        for (let i = 0; i < orbs.length; i++) {
          const angle = elapsed * (1 + boost * 0.8) + i * 0.5236;
          orbs[i].position.set(
            Math.cos(angle) * 5,
            Math.sin(angle * 2) * 1.2,
            Math.sin(angle) * 5,
          );
        }

        points.rotation.y = elapsed * 0.08 + boost * 0.12;
        points.rotation.x = elapsed * 0.03;

        camera.position.x += (mx * 5.2 - camera.position.x) * 0.04;
        camera.position.y += (-my * 3.6 - window.scrollY * 0.0035 - camera.position.y) * 0.04;
        camera.position.z = 14 + Math.min(window.scrollY * 0.004, 6);
        camera.lookAt(0, 0, 0);
        renderer.render(scene, camera);
      }

      if (isSoftwareGl) {
        scheduleAfterDraw(tick);
      } else {
        frameId = window.requestAnimationFrame(tick);
      }
    };

    tick();

    return () => {
      disposed = true;
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(timeoutId);
      window.removeEventListener('resize', fit);
      window.removeEventListener('pointermove', handlePointer);
      applyThreeColorsRef.current = null;
      geometry.dispose();
      pointsMat.dispose();
      knotGeo.dispose();
      knotMat.dispose();
      icoGeo.dispose();
      icoMat.dispose();
      orbGeo.dispose();
      orbMats.forEach((m) => m.dispose());
      renderer.dispose();
    };
  }, [boostRef]);

  // 2D seasonal particle canvas (petals, fireflies, leaves, snow)
  useEffect(() => {
    const canvas = fxCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    let particles: Particle2D[] = [];
    let rafId = 0;

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };

    const seed = () => {
      const s = seasonRef.current;
      const count = s === 'winter' ? 90 : 58;
      const driftUp = s === 'summer';
      particles = Array.from({ length: count }, (_, i) => ({
        x: Math.random() * canvas.width,
        y: Math.random() * canvas.height,
        r: driftUp ? 1.5 + Math.random() * 2.8 : 2.8 + Math.random() * 4.5,
        vx: (Math.random() - 0.5) * 0.55,
        vy: driftUp ? -(0.2 + Math.random() * 0.55) : 0.45 + Math.random() * 1.1,
        a: Math.random() * Math.PI * 2,
        va: (Math.random() - 0.5) * 0.04,
        s: Math.random() * Math.PI * 2,
        c: i % 4,
      }));
    };

    reseedFxRef.current = seed;
    resize();
    seed();
    window.addEventListener('resize', resize);

    const loop = () => {
      rafId = window.requestAnimationFrame(loop);
      if (document.hidden) return;
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      const s = seasonRef.current;
      const colors = SEASONS[s].particles || [isDarkRef.current ? '#ffffff' : '#7eb0e6'];

      for (const p of particles) {
        p.s += 0.02;
        p.x += p.vx + Math.sin(p.s) * (s === 'winter' ? 0.35 : 0.72);
        p.y += p.vy;
        p.a += p.va;

        if (p.y > h + 20) {
          p.y = -20;
          p.x = Math.random() * w;
        }
        if (p.y < -20) {
          p.y = h + 20;
          p.x = Math.random() * w;
        }
        if (p.x > w + 20) p.x = -20;
        if (p.x < -20) p.x = w + 20;

        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.a);
        ctx.fillStyle = colors[p.c % colors.length];

        if (s === 'winter') {
          ctx.globalAlpha = 0.78;
          ctx.beginPath();
          ctx.arc(0, 0, p.r * 0.52, 0, Math.PI * 2);
          ctx.fill();
        } else if (s === 'summer') {
          ctx.globalAlpha = 0.36 + 0.35 * Math.sin(p.s * 3);
          ctx.beginPath();
          ctx.arc(0, 0, p.r, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.globalAlpha = 0.72;
          ctx.beginPath();
          ctx.ellipse(
            0,
            0,
            p.r * (s === 'autumn' ? 1.9 : 1.5),
            p.r * (s === 'autumn' ? 0.95 : 0.78),
            0,
            0,
            Math.PI * 2,
          );
          ctx.fill();
        }

        ctx.restore();
      }
    };

    loop();

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      reseedFxRef.current = null;
    };
  }, []);

  return (
    <div className="ambient-bg" aria-hidden="true">
      <div className="ambient-blob ambient-blob-1" />
      <div className="ambient-blob ambient-blob-2" />
      <div className="ambient-blob ambient-blob-3" />
      <canvas ref={glCanvasRef} className="absolute inset-0 h-full w-full opacity-75 pointer-events-none" />
      <canvas ref={fxCanvasRef} className="absolute inset-0 h-full w-full pointer-events-none" />
    </div>
  );
}
