"use client";

import { useState, Suspense, useEffect, useRef, useCallback } from "react";
import { Canvas, useThree } from "@react-three/fiber";
import { OrbitControls, useGLTF, Html, Environment, ContactShadows, useProgress } from "@react-three/drei";
import * as THREE from "three";

// ─── Path file GLB ────────────────────────────────────────────────────────────
const GLB_PATH = "/assets/3dGedung.glb";

// ─── Data informasi gedung ────────────────────────────────────────────────────
const INFO_GEDUNG = {
  nama: "Gedung Rektorat",
  universitas: 'UPN "Veteran" Yogyakarta',
  jenis: "Gedung Administrasi Pusat",
  fungsi: "Pusat Kegiatan Administratif & Pimpinan Kampus",
  lokasi: "Jl. SWK 104 (Lingkar Utara), Condongcatur, Depok, Sleman, DIY",
  deskripsi:
    'Gedung Rektorat UPN "Veteran" Yogyakarta merupakan pusat kegiatan administratif dan pimpinan kampus. Di sini berkedudukan Rektor, para Wakil Rektor, serta unit-unit administrasi utama yang mengelola seluruh operasional universitas.',
  tahunBerdiri: "1958",
  luas: "± 4.200 m²",
  lantai: "4 Lantai",
};

// ─── Model 3D + Auto-fit kamera ──────────────────────────────────────────────
function RektoratModel({
  onGedungClick,
  onLoaded,
}: {
  onGedungClick: () => void;
  onLoaded: () => void;
}) {
  const gltf = useGLTF(GLB_PATH, "https://www.gstatic.com/draco/versioned/decoders/1.5.5/");
  const { camera, controls } = useThree() as any;
  const fitted = useRef(false);

  useEffect(() => {
    if (!gltf?.scene || fitted.current) return;
    fitted.current = true;

    // Normalisasi GIS: Derajat ke Meter
    const DEG_TO_METER = 111320;
    
    // 1. Reset awal agar perhitungan bersih
    gltf.scene.position.set(0, 0, 0);
    gltf.scene.scale.set(1, 1, 1);
    gltf.scene.updateMatrixWorld(true);

    const geoBox = new THREE.Box3().setFromObject(gltf.scene);
    const geoCenter = geoBox.getCenter(new THREE.Vector3());
    const isGIS = geoCenter.x > 100 && geoCenter.x < 120;

    if (isGIS) {
      // Scale sumbu geografis
      gltf.scene.scale.set(DEG_TO_METER, 1, DEG_TO_METER);
      gltf.scene.updateMatrixWorld(true);
      
      // Hitung ulang box setelah scale
      const box = new THREE.Box3().setFromObject(gltf.scene);
      const center = box.getCenter(new THREE.Vector3());
      const min = box.min;
      
      // Posisikan: Center X & Z di origin, tapi Y (alas) di 0 agar menapak
      gltf.scene.position.set(-center.x, -min.y, -center.z);
      gltf.scene.updateMatrixWorld(true);
    }

    // 2. Paksa semua mesh terlihat dengan material asli & perhalus
    gltf.scene.traverse((child: any) => {
      if (child.isMesh) {
        child.visible = true;
        child.castShadow = true;
        child.receiveShadow = true;
        
        if (child.material) {
          // Maksimalkan kualitas material
          child.material.side = THREE.DoubleSide;
          child.material.metalness = 0.4;
          child.material.roughness = 0.6;
          child.material.envMapIntensity = 2.5; // Tingkatkan pantulan lingkungan
          
          if (child.material.map) {
            child.material.map.anisotropy = 16; // Ketajaman tekstur maksimal
            child.material.map.magFilter = THREE.LinearFilter;
            child.material.map.minFilter = THREE.LinearMipmapLinearFilter;
            child.material.map.needsUpdate = true;
          }

          // Perhalus shading jika vertex normals tersedia
          if (child.geometry) {
            child.geometry.computeVertexNormals();
          }
        }
      }
    });

    // 3. Hitung bounding box baru (dalam meter)
    const realBox = new THREE.Box3().setFromObject(gltf.scene);
    const realSize = realBox.getSize(new THREE.Vector3());
    const realCenter = realBox.getCenter(new THREE.Vector3());
    const maxDim = Math.max(realSize.x, realSize.y, realSize.z) || 50;

    // 4. Atur posisi kamera berdasarkan ukuran model yang sudah benar
    const fov = (camera as THREE.PerspectiveCamera).fov || 50;
    const fovRad = (fov * Math.PI) / 180;
    let distance = (maxDim / 2) / Math.tan(fovRad / 2);
    distance *= 1.4;

    // Target ke center model yang sudah ternormalisasi
    const targetPoint = new THREE.Vector3(0, realCenter.y, 0);

    camera.position.set(distance * 1.1, realCenter.y + distance * 0.6, distance * 1.1);
    camera.near = 0.1;
    camera.far = 10000;
    camera.lookAt(targetPoint);
    camera.updateProjectionMatrix();

    if (controls) {
      controls.target.copy(targetPoint);
      controls.minDistance = 5;
      controls.maxDistance = distance * 4;
      controls.update();
    }

    onLoaded();
  }, [gltf, camera, controls, onLoaded]);

  return (
    <primitive
      object={gltf.scene}
      onClick={(event: any) => {
        event.stopPropagation();
        onGedungClick();
      }}
    />
  );
}

useGLTF.preload(GLB_PATH, "https://www.gstatic.com/draco/versioned/decoders/1.5.5/");

// ─── Ground plane ────────────────────────────────────────────────────────────
function Ground() {
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.05, 0]} receiveShadow>
      <planeGeometry args={[2000, 2000]} />
      <meshStandardMaterial color="#0a1224" roughness={1} metalness={0.1} />
    </mesh>
  );
}

// ─── Loading overlay ──────────────────────────────────────────────────────────
function LoadingOverlay() {
  const { progress } = useProgress();
  
  return (
    <div style={styles.loadingOverlay}>
      <div style={styles.loadingCard}>
        <div style={styles.spinner} />
        <p style={styles.loadingTitle}>Memuat Model 3D… {progress.toFixed(0)}%</p>
        <p style={styles.loadingSubtitle}>
          Gedung Rektorat UPN &quot;Veteran&quot; Yogyakarta
        </p>
        <div style={styles.progressContainer}>
          <div style={{...styles.progressBar, width: `${progress}%`}} />
        </div>
        <p style={styles.loadingNote}>File 40 MB — mohon tunggu sebentar</p>
      </div>
    </div>
  );
}

// ─── Info Panel ───────────────────────────────────────────────────────────────
function InfoPanel({ onClose }: { onClose: () => void }) {
  return (
    <div style={styles.infoPanel}>
      <div style={styles.infoPanelHeader}>
        <div>
          <div style={styles.infoTag}>Gedung Administrasi</div>
          <h2 style={styles.infoTitle}>{INFO_GEDUNG.nama}</h2>
          <p style={styles.infoUniv}>{INFO_GEDUNG.universitas}</p>
        </div>
        <button style={styles.closeBtn} onClick={onClose} aria-label="Tutup">
          ✕
        </button>
      </div>
      <div style={styles.divider} />
      <div style={styles.infoBody}>
        {[
          { icon: "🏛️", label: "Jenis Bangunan", value: INFO_GEDUNG.jenis },
          { icon: "⚙️", label: "Fungsi Utama", value: INFO_GEDUNG.fungsi },
          { icon: "📍", label: "Lokasi", value: INFO_GEDUNG.lokasi },
          { icon: "📅", label: "Tahun Berdiri", value: INFO_GEDUNG.tahunBerdiri },
          { icon: "📐", label: "Luas Bangunan", value: INFO_GEDUNG.luas },
          { icon: "🏢", label: "Jumlah Lantai", value: INFO_GEDUNG.lantai },
        ].map((item) => (
          <div key={item.label} style={styles.infoRow}>
            <span style={styles.infoIcon}>{item.icon}</span>
            <div>
              <p style={styles.infoLabel}>{item.label}</p>
              <p style={styles.infoValue}>{item.value}</p>
            </div>
          </div>
        ))}
        <div style={styles.descBox}>
          <p style={styles.descLabel}>📝 Deskripsi</p>
          <p style={styles.descText}>{INFO_GEDUNG.deskripsi}</p>
        </div>
      </div>
    </div>
  );
}

// ─── Controls hint ────────────────────────────────────────────────────────────
function ControlsHint() {
  return (
    <div style={styles.hint}>
      <span style={styles.hintItem}>🖱️ Klik &amp; Seret — Rotate</span>
      <span style={styles.hintDot}>·</span>
      <span style={styles.hintItem}>🔍 Scroll — Zoom</span>
      <span style={styles.hintDot}>·</span>
      <span style={styles.hintItem}>🤏 Klik Gedung — Info</span>
    </div>
  );
}

// ─── Top Bar ──────────────────────────────────────────────────────────────────
function TopBar() {
  return (
    <div style={styles.topBar}>
      <div style={styles.topBarLogo}>
        <div style={styles.logoDot} />
        <span style={styles.logoText}>WebGIS 3D</span>
      </div>
      <div style={styles.topBarTitle}>
        Gedung Rektorat · UPN &quot;Veteran&quot; Yogyakarta
      </div>
      <div style={styles.topBarBadge}>
        <span style={styles.liveDot} />
        Live 3D
      </div>
    </div>
  );
}

// ─── Halaman Utama ────────────────────────────────────────────────────────────
export default function Home() {
  const [showInfo, setShowInfo] = useState(false);
  const [isLoaded, setIsLoaded] = useState(false);
  const { progress } = useProgress();

  const handleLoaded = useCallback(() => {
    setIsLoaded(true);
  }, []);

  return (
    <main style={styles.main}>
      <TopBar />

      {!isLoaded && <LoadingOverlay />}
      {showInfo && <InfoPanel onClose={() => setShowInfo(false)} />}
      <ControlsHint />

      <Canvas
        shadows
        dpr={[1, 2]} // High DPI support
        gl={{
          antialias: true,
          alpha: true,
          stencil: false,
          depth: true,
          powerPreference: "high-performance",
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.5, // Lebih cerah dan detail
        }}
        camera={{ position: [150, 100, 150], fov: 45, near: 0.1, far: 20000 }}
        style={{ width: "100%", height: "100%" }}
      >
        <color attach="background" args={["#0d1b2a"]} />

        {/* Pencahayaan Studio */}
        <ambientLight intensity={1.2} />
        <hemisphereLight color="#ffffff" groundColor="#1a2640" intensity={0.8} />
        
        <directionalLight
          position={[150, 400, 100]}
          intensity={3.0}
          castShadow
          shadow-mapSize={[4096, 4096]} // Resolusi bayangan ultra
          shadow-camera-left={-300}
          shadow-camera-right={300}
          shadow-camera-top={300}
          shadow-camera-bottom={-300}
          shadow-bias={-0.00005}
        />

        <directionalLight
          position={[-150, 200, -100]}
          intensity={1.5}
          color="#cfe2ff" // Rim light kebiruan
        />

        {/* Environment HDR untuk metalness & detail */}
        <Environment preset="city" environmentIntensity={1.2} />

        <OrbitControls 
          makeDefault 
          enableDamping 
          dampingFactor={0.05}
          minPolarAngle={0}
          maxPolarAngle={Math.PI / 2.1} 
        />

        <Ground />

        <Suspense
          fallback={
            <Html center>
              <div style={{ 
                color: "white", 
                textAlign: "center", 
                background: "rgba(0,0,0,0.7)", 
                padding: "30px 40px", 
                borderRadius: 20, 
                backdropFilter: "blur(15px)",
                border: "1px solid rgba(255,255,255,0.1)"
              }}>
                <div style={styles.spinner} />
                <h3 style={{ margin: "10px 0" }}>Optimalisasi Visual...</h3>
                <p style={{ margin: 0, opacity: 0.6 }}>{progress.toFixed(0)}%</p>
              </div>
            </Html>
          }
        >
          <RektoratModel
            onGedungClick={() => setShowInfo(true)}
            onLoaded={handleLoaded}
          />
        </Suspense>

        <ContactShadows 
          position={[0, 0, 0]} 
          opacity={0.6} 
          scale={600} 
          blur={1.8} 
          far={40} 
          resolution={2048} // Bayangan dasar lebih tajam
          color="#000000"
        />
      </Canvas>
    </main>
  );
}

// ─── Inline Styles ────────────────────────────────────────────────────────────
const styles: Record<string, React.CSSProperties> = {
  main: {
    width: "100vw",
    height: "100vh",
    position: "relative",
    background: "#0d1b2a",
    overflow: "hidden",
  },

  /* Loading */
  loadingOverlay: {
    position: "absolute",
    inset: 0,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    background: "linear-gradient(135deg, #0a0f1e, #0d1833)",
    zIndex: 50,
  },
  loadingCard: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: 12,
    background: "rgba(255,255,255,0.04)",
    border: "1px solid rgba(255,255,255,0.08)",
    borderRadius: 20,
    padding: "40px 48px",
  },
  spinner: {
    width: 52,
    height: 52,
    border: "3px solid rgba(59,130,246,0.15)",
    borderTop: "3px solid #3b82f6",
    borderRadius: "50%",
    animation: "spin 1s linear infinite",
    marginBottom: 8,
  },
  loadingTitle: { margin: 0, color: "#fff", fontSize: 20, fontWeight: 700 },
  loadingSubtitle: { margin: 0, color: "rgba(255,255,255,0.6)", fontSize: 14 },
  loadingNote: { margin: 0, color: "rgba(255,255,255,0.3)", fontSize: 12, fontStyle: "italic" },

  progressContainer: {
    width: "100%",
    height: 6,
    background: "rgba(255,255,255,0.1)",
    borderRadius: 3,
    marginTop: 10,
    marginBottom: 5,
    overflow: "hidden",
  },
  progressBar: {
    height: "100%",
    background: "#3b82f6",
    transition: "width 0.3s ease",
  },

  /* Top Bar */
  topBar: {
    position: "absolute",
    top: 0, left: 0, right: 0,
    height: 56,
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    padding: "0 24px",
    background: "rgba(8,14,32,0.85)",
    backdropFilter: "blur(12px)",
    borderBottom: "1px solid rgba(255,255,255,0.08)",
    zIndex: 20,
  },
  topBarLogo: { display: "flex", alignItems: "center", gap: 10 },
  logoDot: {
    width: 10, height: 10, borderRadius: "50%",
    background: "linear-gradient(135deg,#3b82f6,#06b6d4)",
    boxShadow: "0 0 8px #3b82f6",
    animation: "pulse-dot 2s infinite",
  },
  logoText: { color: "#fff", fontWeight: 700, fontSize: 16, letterSpacing: "0.03em" },
  topBarTitle: { color: "rgba(255,255,255,0.6)", fontSize: 13 },
  topBarBadge: {
    display: "flex", alignItems: "center", gap: 6,
    background: "rgba(6,182,212,0.12)",
    border: "1px solid rgba(6,182,212,0.25)",
    borderRadius: 20, padding: "4px 12px",
    fontSize: 12, color: "#06b6d4", fontWeight: 500,
  },
  liveDot: {
    width: 6, height: 6, borderRadius: "50%",
    background: "#06b6d4", animation: "pulse-dot 1.5s infinite",
  },

  /* Info Panel */
  infoPanel: {
    position: "absolute",
    top: 72, right: 20, width: 340,
    maxHeight: "calc(100vh - 100px)",
    background: "rgba(10,18,40,0.93)",
    backdropFilter: "blur(20px)",
    border: "1px solid rgba(255,255,255,0.1)",
    borderRadius: 16,
    boxShadow: "0 24px 60px rgba(0,0,0,0.6)",
    zIndex: 15,
    animation: "fadeInRight 0.35s ease",
    overflowY: "auto",
  },
  infoPanelHeader: {
    display: "flex", justifyContent: "space-between", alignItems: "flex-start",
    padding: "20px 20px 16px",
  },
  infoTag: {
    display: "inline-block",
    background: "rgba(59,130,246,0.2)",
    border: "1px solid rgba(59,130,246,0.35)",
    borderRadius: 20, padding: "3px 10px",
    fontSize: 11, color: "#93c5fd", fontWeight: 500,
    marginBottom: 8, textTransform: "uppercase", letterSpacing: "0.04em",
  },
  infoTitle: { margin: "0 0 4px", fontSize: 22, fontWeight: 700, color: "#fff", lineHeight: 1.2 },
  infoUniv: { margin: 0, fontSize: 13, color: "rgba(255,255,255,0.45)" },
  closeBtn: {
    background: "rgba(255,255,255,0.07)",
    border: "1px solid rgba(255,255,255,0.12)",
    borderRadius: 8, color: "rgba(255,255,255,0.6)",
    cursor: "pointer", fontSize: 14, fontWeight: 600,
    width: 32, height: 32,
    display: "flex", alignItems: "center", justifyContent: "center",
    flexShrink: 0, marginTop: 4,
  },
  divider: {
    height: 1,
    background: "linear-gradient(90deg,transparent,rgba(255,255,255,0.1),transparent)",
    margin: "0 20px",
  },
  infoBody: { padding: "16px 20px 20px", display: "flex", flexDirection: "column", gap: 10 },
  infoRow: {
    display: "flex", alignItems: "flex-start", gap: 12,
    padding: "10px 12px",
    background: "rgba(255,255,255,0.04)",
    borderRadius: 10, border: "1px solid rgba(255,255,255,0.06)",
  },
  infoIcon: { fontSize: 18, lineHeight: 1, flexShrink: 0, marginTop: 2 },
  infoLabel: {
    margin: "0 0 2px", fontSize: 10, color: "rgba(255,255,255,0.4)",
    fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.06em",
  },
  infoValue: { margin: 0, fontSize: 13, color: "rgba(255,255,255,0.88)", lineHeight: 1.4 },
  descBox: {
    background: "rgba(59,130,246,0.07)",
    border: "1px solid rgba(59,130,246,0.15)",
    borderRadius: 10, padding: 14,
  },
  descLabel: {
    margin: "0 0 6px", fontSize: 10, color: "#93c5fd",
    fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.06em",
  },
  descText: { margin: 0, fontSize: 12.5, color: "rgba(255,255,255,0.65)", lineHeight: 1.65 },

  /* Hint */
  hint: {
    position: "absolute",
    bottom: 20, left: "50%",
    transform: "translateX(-50%)",
    display: "flex", alignItems: "center", gap: 12,
    background: "rgba(8,14,32,0.8)",
    backdropFilter: "blur(10px)",
    border: "1px solid rgba(255,255,255,0.07)",
    borderRadius: 24, padding: "8px 20px",
    zIndex: 20, whiteSpace: "nowrap",
  },
  hintItem: { color: "rgba(255,255,255,0.55)", fontSize: 12 },
  hintDot: { color: "rgba(255,255,255,0.2)", fontSize: 16 },
};
