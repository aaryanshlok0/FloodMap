import { Canvas, useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { buildCity } from "./geometry";

export const ALL_LAYERS = {
  roads: true,
  flooded: true,
  bridges: true,
  houses: true,
  hospital: true,
  river: true,
};

const COLOR = {
  normal: "#c9b98c",
  driveway: "#8d7f5c",
  bridge: "#b4d7cd",
  flooded: "#8ea8c3",
  closed: "#e0574c",
  house: "#ffeeb3",
  hospital: "#f47321",
};

const KIND_LABEL = {
  normal: "open road",
  driveway: "driveway",
  bridge: "open bridge",
  flooded: "flooded",
  closed: "closed",
};

function hasWebGL() {
  try {
    const canvas = document.createElement("canvas");
    return Boolean(canvas.getContext("webgl2") || canvas.getContext("webgl"));
  } catch {
    return false;
  }
}

function Instances({ parts, visible = true, onHover }) {
  const meshRef = useRef(null);

  useLayoutEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const matrix = new THREE.Matrix4();
    const position = new THREE.Vector3();
    const quaternion = new THREE.Quaternion();
    const euler = new THREE.Euler();
    const scale = new THREE.Vector3();
    const color = new THREE.Color();

    parts.forEach((part, index) => {
      position.fromArray(part.position);
      euler.set(0, part.rotationY || 0, 0);
      quaternion.setFromEuler(euler);
      scale.fromArray(part.scale);
      matrix.compose(position, quaternion, scale);
      mesh.setMatrixAt(index, matrix);
      mesh.setColorAt(index, color.set(part.color));
    });

    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [parts, visible]);

  if (!visible || parts.length === 0) return null;

  return (
    <instancedMesh
      ref={meshRef}
      args={[undefined, undefined, parts.length]}
      onPointerMove={(event) => {
        event.stopPropagation();
        const index = event.instanceId;
        onHover?.(index === undefined ? null : parts[index]?.meta ?? null);
      }}
      onPointerOut={(event) => {
        event.stopPropagation();
        onHover?.(null);
      }}
    >
      <boxGeometry args={[1, 1, 1]} />
      <meshStandardMaterial roughness={0.72} metalness={0.06} />
    </instancedMesh>
  );
}

function Ground({ bounds }) {
  const size = Math.max(bounds.width, bounds.depth) + 4;
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.03, 0]}>
        <planeGeometry args={[size, size]} />
        <meshStandardMaterial color="#0c1522" roughness={0.96} metalness={0} />
      </mesh>
      <gridHelper
        args={[size, Math.max(10, Math.round(size)), "#233345", "#151f2c"]}
        position={[0, -0.01, 0]}
      />
    </group>
  );
}

function Rig({ view, resetSignal, autoRotate }) {
  const controls = useRef(null);
  const { camera } = useThree();
  const saved = useRef(false);
  const handled = useRef(-1);

  useEffect(() => {
    if (!controls.current || saved.current) return;
    controls.current.saveState();
    saved.current = true;
  }, []);

  useEffect(() => {
    if (!controls.current) return;

    if (resetSignal !== handled.current) {
      handled.current = resetSignal;
      if (resetSignal > 0) {
        controls.current.reset();
        return;
      }
    }

    if (view === "top") {
      camera.position.set(0.001, 15, 0.001);
    } else {
      camera.position.set(8, 7, 9);
    }
    controls.current.target.set(0, 0, 0);
    controls.current.update();
  }, [view, resetSignal, camera]);

  return (
    <OrbitControls
      ref={controls}
      enableDamping
      dampingFactor={0.08}
      autoRotate={autoRotate}
      autoRotateSpeed={0.42}
      minDistance={5}
      maxDistance={28}
      maxPolarAngle={Math.PI / 2.05}
      enablePan={false}
    />
  );
}

function partsFor(city) {
  const open = [];
  const flooded = [];
  const bridges = [];
  const closed = [];

  city.roads.forEach((road) => {
    const dx = road.b.x - road.a.x;
    const dz = road.b.z - road.a.z;
    const length = Math.hypot(dx, dz) || 0.001;
    const angle = Math.atan2(dz, dx);
    const thickness =
      road.kind === "bridge" ? 0.15 : road.kind === "driveway" ? 0.07 : road.kind === "closed" ? 0.1 : 0.1;

    const part = {
      position: [(road.a.x + road.b.x) / 2, 0.03, (road.a.z + road.b.z) / 2],
      rotationY: -angle,
      scale: [length, 0.05, thickness],
      color: COLOR[road.kind],
      meta: { type: "road", id: road.id, kind: road.kind, status: road.status },
    };

    if (road.kind === "closed") closed.push(part);
    else if (road.kind === "flooded") flooded.push(part);
    else if (road.kind === "bridge") bridges.push(part);
    else open.push(part);
  });

  const houses = city.houses.map((house) => ({
    position: [house.x, 0.28, house.z],
    rotationY: 0,
    scale: [0.52, 0.52, 0.52],
    color: COLOR.house,
    meta: { type: "house", id: house.id },
  }));

  const hospital = city.hospital
    ? [
        {
          position: [city.hospital.x, 0.36, city.hospital.z],
          rotationY: 0,
          scale: [0.72, 0.72, 0.72],
          color: COLOR.hospital,
          meta: { type: "hospital" },
        },
      ]
    : [];

  return { open, flooded, bridges, closed, houses, hospital };
}

function describe(meta) {
  if (!meta) return null;
  if (meta.type === "house") return `House ${meta.id}`;
  if (meta.type === "hospital") return "Hospital";
  return `Road ${meta.id} · ${KIND_LABEL[meta.kind] || meta.kind}`;
}

export default function CityScene({
  scene,
  layers = ALL_LAYERS,
  height = 420,
  autoRotate = false,
  interactive = true,
  view = "iso",
  resetSignal = 0,
  fallbackSrc,
  caption,
}) {
  const city = useMemo(() => buildCity(scene), [scene]);
  const [webgl] = useState(hasWebGL);
  const [reduced] = useState(() => {
    try {
      return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    } catch {
      return false;
    }
  });
  const [hover, setHover] = useState(null);
  const stageRef = useRef(null);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return undefined;

    // The renderer attaches its resize listener after the canvas mounts, so a single
    // nudge can land too early. Retry until the drawing buffer matches the stage.
    const sync = () => {
      const canvas = stage.querySelector("canvas");
      if (!canvas) return;
      if (
        canvas.clientWidth === stage.clientWidth &&
        canvas.clientHeight === stage.clientHeight
      ) {
        return;
      }
      window.dispatchEvent(new Event("resize"));
    };

    const timers = [0, 150, 500, 1200].map((delay) => window.setTimeout(sync, delay));
    let observer = null;
    let pending = 0;
    if (typeof ResizeObserver !== "undefined") {
      // The observer fires before the new layout settles, so wait a frame first.
      observer = new ResizeObserver(() => {
        window.clearTimeout(pending);
        pending = window.setTimeout(sync, 130);
      });
      observer.observe(stage);
    }

    return () => {
      timers.forEach((timer) => window.clearTimeout(timer));
      window.clearTimeout(pending);
      observer?.disconnect();
    };
  }, []);

  const parts = useMemo(() => partsFor(city), [city]);
  const rotate = autoRotate && !reduced;
  const tip = interactive ? describe(hover) || "Drag to orbit · scroll to zoom" : null;

  if (!webgl) {
    return (
      <div className="city-fallback" style={{ minHeight: height }}>
        {fallbackSrc ? <img src={fallbackSrc} alt={caption || "Flat map fallback"} /> : null}
        <p className="muted">
          3D is unavailable in this browser, so the flat 2D map is shown instead.
        </p>
      </div>
    );
  }

  return (
    <div className="city-stage" ref={stageRef} style={{ height }}>
      <Canvas
        dpr={[1, 1.75]}
        camera={{ position: [8, 7, 9], fov: 42 }}
        gl={{ antialias: true }}
        onPointerMissed={() => setHover(null)}
      >
        <color attach="background" args={["#0a121e"]} />
        <fog attach="fog" args={["#0a121e", 16, 36]} />
        <ambientLight intensity={0.9} />
        <directionalLight position={[6, 10, 4]} intensity={1.1} />
        <directionalLight position={[-8, 6, -6]} intensity={0.35} color="#8ea8c3" />

        <Ground bounds={city.bounds} />

        {layers.river
          ? city.rivers.map((river, index) => (
              <mesh
                key={`river-${index}`}
                rotation={[-Math.PI / 2, 0, 0]}
                position={[0, 0.006, river.z]}
              >
                <planeGeometry args={[city.bounds.width + 1.2, river.depth * 2]} />
                <meshBasicMaterial color="#4f6d86" transparent opacity={0.9} />
              </mesh>
            ))
          : null}

        <Instances
          parts={parts.open}
          visible={layers.roads}
          onHover={interactive ? setHover : undefined}
        />
        <Instances
          parts={parts.flooded}
          visible={layers.flooded}
          onHover={interactive ? setHover : undefined}
        />
        <Instances
          parts={parts.bridges}
          visible={layers.bridges}
          onHover={interactive ? setHover : undefined}
        />
        <Instances
          parts={parts.closed}
          visible={layers.roads}
          onHover={interactive ? setHover : undefined}
        />
        <Instances
          parts={parts.houses}
          visible={layers.houses}
          onHover={interactive ? setHover : undefined}
        />
        <Instances
          parts={parts.hospital}
          visible={layers.hospital}
          onHover={interactive ? setHover : undefined}
        />

        <Rig view={view} resetSignal={resetSignal} autoRotate={rotate} />
      </Canvas>
      {tip ? <div className="city-tip" aria-live="polite">{tip}</div> : null}
    </div>
  );
}
