// Orquesta la escena Three.js: tema, estadio, coches, pelota, pads, efectos, post-proceso, cámara e
// interpolación. También ofrece una vista previa giratoria para el garaje.
import {
  ACESFilmicToneMapping,
  AmbientLight,
  Color,
  DirectionalLight,
  Fog,
  Group,
  HalfFloatType,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PCFShadowMap,
  PCFSoftShadowMap,
  CylinderGeometry,
  PMREMGenerator,
  type Texture,
  PerspectiveCamera,
  Quaternion,
  Scene,
  TorusGeometry,
  Vector2,
  Vector3,
  WebGLRenderTarget,
  WebGLRenderer,
} from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { FXAAShader } from 'three/examples/jsm/shaders/FXAAShader.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { BALL, CAR_BODIES, THEMES } from '../config';
import type { CarBodyId, GoalExplosion, Theme, TrailStyle } from '../config';
import type { RenderFrame } from '../replay';
import { Vec3 } from '../sim';
import type { SimEvent, World } from '../sim';
import { buildArena } from './arenaMesh';
import type { ArenaVisual } from './arenaMesh';
import { buildBallMesh } from './ballMesh';
import type { BallVisual } from './ballMesh';
import { buildPadMeshes } from './boostPadMesh';
import type { PadVisuals } from './boostPadMesh';
import { CameraRig } from './cameraRig';
import type { CameraPose } from './cameraRig';
import { buildCarMesh } from './carMesh';
import type { CarLook, CarVisual } from './carMesh';
import { DebugDraw } from './debugDraw';
import { Effects, createFxCar } from './effects';
import type { FxCar } from './effects';
import { TIERS } from './quality';
import type { Quality, Tier } from './quality';
import { ShadowBlobs } from './shadowBlobs';
import { buildStadium } from './stadium';
import type { StadiumVisual } from './stadium';

/** Opciones de dibujo para repeticiones, cámaras externas y vista previa del garaje. */
export interface RenderView {
  frame?: RenderFrame;
  pose?: CameraPose;
}

const SUN_OFFSET = new Vector3(0.45, 0.9, 0.35).normalize();
const SHADOW_RANGE = 1700;

export class GameRenderer {
  readonly renderer: WebGLRenderer;
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(110, 1, 5, 40000);
  readonly rig = new CameraRig();
  readonly debug = new DebugDraw();
  readonly effects = new Effects();
  /** Raíz en espacio de simulación (z arriba) rotada al espacio de Three (y arriba). */
  private readonly simRoot = new Group();
  private arena: ArenaVisual | null = null;
  private stadium: StadiumVisual | null = null;
  private ball: BallVisual;
  private pads: PadVisuals | null = null;
  private blobs = new ShadowBlobs(8);
  /** Nivel de calidad vigente (puede cambiar en caliente por el gobernador). */
  quality: Quality = TIERS.medium;
  private envTexture: Texture | null = null;
  private lookOf: ((carId: number) => CarLook) | null = null;
  private explosionOf: (carId: number) => GoalExplosion = () => 'classic';
  private renderScale = 1;
  private frameCounter = 0;
  private visuals: CarVisual[] = [];
  private cars: { visual: CarVisual; wheelSpin: number }[] = [];
  private trails: TrailStyle[] = [];
  private explosions: GoalExplosion[] = [];
  private fxCars: FxCar[] = [];
  private sun: DirectionalLight;
  private hemi: HemisphereLight;
  private world: World | null = null;
  private focusCarId = 0;
  private ballScale = 1;
  private themeId: Theme | null = null;
  /** Posición interpolada (o de repetición) de cada coche en el último frame. */
  carRenderPos: Vec3[] = [];

  // Post-proceso.
  private composer: EffectComposer | null = null;
  private bloom: UnrealBloomPass | null = null;
  /** Suavizado de bordes barato para el nivel medio (el alto usa MSAA). */
  private fxaa: ShaderPass | null = null;

  // Vista previa del garaje.
  private preview: {
    visual: CarVisual;
    platform: Mesh;
    ring: Mesh;
    lights: Group;
    time: number;
  } | null = null;
  /** Cámara orbital del garaje: giro del coche, elevación (rad), distancia y giro automático. */
  private pvAngle = 0.7;
  private pvPitch = 0.3;
  private pvDist = 430;
  pvAuto = true;
  private previewBodyId: CarBodyId = 'octane';
  private previewFx: FxCar = createFxCar();

  private carPos = new Vec3();
  readonly ballPos = new Vec3();
  private tq = new Quaternion();
  private tq2 = new Quaternion();
  private tv = new Vector3();
  private tmpPose: CameraPose = { position: new Vec3(), target: new Vec3(), fov: 45 };
  private width = 1;
  private height = 1;
  private lastTime = 0;

  constructor(canvas: HTMLCanvasElement, tier: Tier = 'medium') {
    this.quality = TIERS[tier];
    this.renderer = new WebGLRenderer({
      canvas,
      // El MSAA del contexto sólo se usa al dibujar directo (nivel bajo): en las GPU débiles se evita.
      antialias: tier === 'high',
      powerPreference: 'high-performance',
    });
    this.renderer.info.autoReset = false;
    this.renderer.toneMapping = ACESFilmicToneMapping;

    this.simRoot.rotation.x = -Math.PI / 2;
    this.scene.add(this.simRoot);

    // Reflejos baratos: entorno procedural prefiltrado una sola vez (sólo se usa en el nivel alto).
    const pmrem = new PMREMGenerator(this.renderer);
    this.envTexture = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.hemi = new HemisphereLight(0xcfe0ff, 0x2a3350, 1.15);
    this.scene.add(this.hemi);
    this.sun = new DirectionalLight(0xfff3dd, 2.4);
    const sc = this.sun.shadow.camera;
    sc.left = -SHADOW_RANGE;
    sc.right = SHADOW_RANGE;
    sc.top = SHADOW_RANGE;
    sc.bottom = -SHADOW_RANGE;
    sc.near = 100;
    sc.far = 6000;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 2;
    this.scene.add(this.sun, this.sun.target);

    this.ball = buildBallMesh(this.quality);
    this.simRoot.add(this.ball.group, this.ball.blob, this.blobs.mesh);
    this.simRoot.add(this.debug.group, this.effects.group);

    this.applyQuality(true);
    this.setTheme('day', true);
  }

  /** Cambia el nivel de calidad en caliente: reconstruye lo que depende de él. */
  setTier(tier: Tier): void {
    if (this.quality.tier === tier) return;
    this.quality = TIERS[tier];
    this.applyQuality(false);
    // Materiales, estadio y coches dependen del nivel (Lambert, público, sombras...).
    const theme = this.themeId;
    this.themeId = null;
    if (theme) this.setTheme(theme, true);
    this.simRoot.remove(this.ball.group, this.ball.blob);
    this.ball = buildBallMesh(this.quality);
    this.ball.mesh.scale.setScalar(this.ballScale);
    this.simRoot.add(this.ball.group, this.ball.blob);
    if (this.world && this.lookOf)
      this.setWorld(this.world, this.focusCarId, this.lookOf, this.explosionOf);
  }

  /** Aplica los ajustes globales del nivel actual (sombras, post-proceso, reflejos, partículas). */
  private applyQuality(initial: boolean): void {
    const q = this.quality;
    const r = this.renderer;
    r.shadowMap.enabled = q.shadows > 0;
    r.shadowMap.type = q.tier === 'high' ? PCFSoftShadowMap : PCFShadowMap;
    this.sun.castShadow = q.shadows > 0;
    if (q.shadows > 0) {
      this.sun.shadow.mapSize.set(q.shadows, q.shadows);
      this.sun.shadow.map?.dispose();
      this.sun.shadow.map = null;
      this.sun.shadow.autoUpdate = !q.shadowLite;
    }
    this.scene.environment = q.envMap ? this.envTexture : null;
    this.effects.setRate(q.particles);
    this.blobs.mesh.visible = q.shadows === 0;
    this.buildComposer();
    this.setRenderScale(initial ? this.renderScale : this.renderScale);
  }

  private buildComposer(): void {
    const q = this.quality;
    if (this.composer) {
      this.composer.dispose();
      this.composer = null;
      this.bloom = null;
      this.fxaa = null;
    }
    if (!q.bloom && q.msaa === 0) return; // dibujo directo: la ruta más barata
    const target = new WebGLRenderTarget(1, 1, { type: HalfFloatType, samples: q.msaa });
    this.composer = new EffectComposer(this.renderer, target);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    if (q.bloom) {
      this.bloom = new UnrealBloomPass(new Vector2(1, 1), 0.3, 0.5, 0.9);
      this.composer.addPass(this.bloom);
      const t = this.themeId ? THEMES[this.themeId] : null;
      if (t) this.setBloomFromTheme(t.bloom);
    }
    // Viñeta suave y un leve aumento de contraste (sólo en medio/alto: un pase de pantalla completa).
    if (q.bloom) {
      this.composer.addPass(
        new ShaderPass({
          uniforms: { tDiffuse: { value: null } },
          vertexShader:
            'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
          fragmentShader: `uniform sampler2D tDiffuse; varying vec2 vUv;
            void main(){
              vec4 c = texture2D(tDiffuse, vUv);
              vec2 d = vUv - 0.5;
              float v = smoothstep(0.35, 0.95, length(d * vec2(1.15, 1.0)));
              c.rgb = (c.rgb - 0.5) * 1.06 + 0.5;
              c.rgb *= 1.0 - v * 0.32;
              gl_FragColor = c;
            }`,
        }),
      );
    }
    this.composer.addPass(new OutputPass());
    if (q.msaa === 0) {
      // FXAA va después de la conversión a sRGB (trabaja sobre el color final).
      this.fxaa = new ShaderPass(FXAAShader);
      this.composer.addPass(this.fxaa);
    }
    this.composer.setPixelRatio(this.renderer.getPixelRatio());
    this.composer.setSize(this.width, this.height);
    this.bloom?.resolution.set(this.width * q.bloomScale, this.height * q.bloomScale);
  }

  private setBloomFromTheme(b: { strength: number; radius: number; threshold: number }): void {
    if (!this.bloom) return;
    this.bloom.strength = b.strength;
    this.bloom.radius = b.radius;
    this.bloom.threshold = b.threshold;
  }

  /** Escala de resolución dinámica (0.5–1): reduce los píxeles dibujados sin tocar el diseño. */
  setRenderScale(scale: number): void {
    this.renderScale = scale;
    const dpr = Math.min(window.devicePixelRatio || 1, this.quality.maxPixelRatio);
    const pr = Math.max(0.4, dpr * scale);
    this.renderer.setPixelRatio(pr);
    this.composer?.setPixelRatio(pr);
    if (this.width > 1) {
      this.renderer.setSize(this.width, this.height, false);
      this.composer?.setSize(this.width, this.height);
      this.bloom?.resolution.set(
        this.width * this.quality.bloomScale,
        this.height * this.quality.bloomScale,
      );
    }
    this.fxaa?.uniforms['resolution'].value.set(
      1 / Math.max(1, this.width * pr),
      1 / Math.max(1, this.height * pr),
    );
    this.effects.setViewportHeight(this.height * pr);
  }

  /** Contadores del último frame (para depuración y pruebas). */
  stats(): { calls: number; triangles: number; geometries: number; textures: number } {
    const i = this.renderer.info;
    return {
      calls: i.render.calls,
      triangles: i.render.triangles,
      geometries: i.memory.geometries,
      textures: i.memory.textures,
    };
  }

  /** Aplica un tema: reconstruye estadio y entorno (geometría idéntica, otra paleta). */
  setTheme(id: Theme, force = false): void {
    if (this.themeId === id && !force) return;
    this.themeId = id;
    const t = THEMES[id];
    if (this.arena) {
      this.simRoot.remove(this.arena.group);
      this.arena.dispose();
    }
    if (this.stadium) {
      this.simRoot.remove(this.stadium.group);
      this.stadium.dispose();
    }
    this.arena = buildArena(t, this.quality);
    this.stadium = buildStadium(t, this.quality);
    this.simRoot.add(this.arena.group, this.stadium.group);
    this.scene.background = new Color(t.background);
    this.scene.fog = new Fog(t.fog, t.fogNear, t.fogFar);
    this.scene.environmentIntensity = t.envIntensity;
    this.scene.environment = this.quality.envMap ? this.envTexture : null;
    this.hemi.color.set(t.hemiSky);
    this.hemi.groundColor.set(t.hemiGround);
    this.hemi.intensity = t.hemiIntensity;
    this.sun.color.set(t.sunColor);
    this.sun.intensity = t.sunIntensity;
    this.renderer.toneMappingExposure = t.exposure;
    this.setBloomFromTheme(t.bloom);
  }

  /** Escala visual de la pelota (mutador de tamaño). */
  setBallScale(scale: number): void {
    this.ball.mesh.scale.setScalar(scale);
    this.ballScale = scale;
  }

  /**
   * Crea los objetos visuales de un mundo. `lookOf` define la apariencia de cada coche y
   * `explosionOf` el estilo de explosión de gol de su dueño.
   */
  setWorld(
    world: World,
    focusCarId: number,
    lookOf: (carId: number) => CarLook,
    explosionOf: (carId: number) => GoalExplosion = () => 'classic',
  ): void {
    this.lookOf = lookOf;
    this.ballHidden = false;
    this.explosionOf = explosionOf;
    this.world = world;
    this.focusCarId = focusCarId;
    for (const c of this.cars) {
      this.simRoot.remove(c.visual.group);
      c.visual.dispose();
    }
    if (this.pads) {
      this.simRoot.remove(this.pads.group);
      this.pads.dispose();
    }
    this.trails = [];
    this.explosions = [];
    this.cars = world.cars.map((car) => {
      const look = lookOf(car.id);
      const visual = buildCarMesh(CAR_BODIES[car.body.id], look, this.quality);
      this.simRoot.add(visual.group);
      this.trails.push(look.trail);
      this.explosions.push(explosionOf(car.id));
      return { visual, wheelSpin: 0 };
    });
    this.carRenderPos = world.cars.map(() => new Vec3());
    this.fxCars = world.cars.map(() => createFxCar());
    this.visuals = this.cars.map((c) => c.visual);
    this.pads = buildPadMeshes(world.pads);
    this.simRoot.add(this.pads.group);
    this.debug.setCars(world.cars);
    this.effects.clear();
    this.stadium?.setScore(0, 0);
    this.rig.reset();
  }

  /** Reacciona a eventos de la simulación (efectos, público, marcador). */
  /** Oculta o muestra la pelota (se oculta al marcar gol). */
  ballHidden = false;

  onEvent(e: SimEvent): void {
    const world = this.world;
    if (!world) return;
    this.effects.onEvent(e, world, (id) => this.explosions[id] ?? 'classic');
    // La pelota desaparece con la explosión del gol y vuelve en el saque (o en la repetición).
    if (e.type === 'matchGoal') this.rig.kick(9);
    else if (e.type === 'demolition') this.rig.kick(5);
    if (e.type === 'goal' || e.type === 'matchGoal') this.ballHidden = true;
    else if (e.type === 'kickoffReset' || e.type === 'replayStart') this.ballHidden = false;
    if (e.type === 'matchGoal') {
      this.stadium?.excite(1);
      this.stadium?.setScore(world.match.score[0], world.match.score[1]);
    } else if (e.type === 'kickoffReset' && world.match.enabled) {
      this.stadium?.setScore(world.match.score[0], world.match.score[1]);
    }
  }

  resize(width: number, height: number): void {
    this.width = width;
    this.height = Math.max(1, height);
    this.setRenderScale(this.renderScale);
    this.camera.aspect = width / Math.max(1, height);
    this.camera.updateProjectionMatrix();
  }

  // ------------------------------------------------------------ vista previa

  /** Muestra (o reconstruye) el coche del garaje sobre una plataforma iluminada. */
  setPreview(bodyId: CarBodyId, look: CarLook): void {
    this.clearPreview();
    const spec = CAR_BODIES[bodyId];
    const visual = buildCarMesh(spec, look, this.quality);
    visual.group.position.set(0, 0, spec.height / 2 + 4);
    const platform = new Mesh(
      new CylinderGeometry(270, 290, 8, 48),
      new MeshStandardMaterial({ color: 0x2c3552, roughness: 0.35, metalness: 0.7 }),
    );
    platform.rotation.x = Math.PI / 2;
    platform.position.set(0, 0, 2);
    // Aro luminoso del color principal del coche.
    const ring = new Mesh(
      new TorusGeometry(262, 3.5, 8, 64),
      new MeshBasicMaterial({ color: look.primary.clone().multiplyScalar(1.6) }),
    );
    ring.position.set(0, 0, 6.5);
    // Luces propias del garaje: principal cálida, contraluz fría y relleno ambiental.
    const lights = new Group();
    const key = new DirectionalLight(0xfff1dc, 2.6);
    key.position.set(380, -420, 520);
    const rim = new DirectionalLight(0x9cc4ff, 1.8);
    rim.position.set(-420, 360, 300);
    lights.add(key, rim, new AmbientLight(0x8091b8, 0.9));
    this.simRoot.add(visual.group, platform, ring, lights);
    this.preview = { visual, platform, ring, lights, time: this.preview?.time ?? 0 };
    this.previewBodyId = bodyId;
    this.trails = [look.trail];
    this.explosions = ['classic'];
  }

  clearPreview(): void {
    if (!this.preview) return;
    const p = this.preview;
    this.simRoot.remove(p.visual.group, p.platform, p.ring, p.lights);
    p.visual.dispose();
    p.platform.geometry.dispose();
    p.ring.geometry.dispose();
    (p.ring.material as MeshBasicMaterial).dispose();
    this.preview = null;
  }

  /** Controles de la cámara del garaje: arrastre (giro/elevación), zoom, vistas fijas y giro automático. */
  garageCamera(cmd: {
    drag?: [number, number];
    zoom?: number;
    view?: 'front' | 'side' | 'rear' | 'top';
    auto?: boolean;
  }): void {
    if (cmd.drag) {
      this.pvAngle += cmd.drag[0] * 0.01;
      this.pvPitch = Math.min(1.25, Math.max(0.04, this.pvPitch + cmd.drag[1] * 0.005));
      this.pvAuto = false;
    }
    if (cmd.zoom) this.pvDist = Math.min(720, Math.max(260, this.pvDist + cmd.zoom));
    if (cmd.view) {
      // La cámara mira desde el azimut 0,7 rad: el ángulo del coche decide qué cara se ve.
      this.pvAuto = false;
      this.pvPitch = cmd.view === 'top' ? 1.2 : 0.22;
      this.pvAngle = { front: 0.7, side: 0.7 - Math.PI / 2, rear: 0.7 + Math.PI, top: 0.7 }[
        cmd.view
      ];
    }
    if (cmd.auto !== undefined) this.pvAuto = cmd.auto;
  }

  get previewActive(): boolean {
    return this.preview !== null;
  }

  /** Dispara una explosión de gol de muestra sobre el coche del garaje. */
  previewExplosion(style: GoalExplosion): void {
    this.effects.setScale(0.3);
    this.effects.goalExplosion(0, style, new Vec3(0, 0, 120));
    this.effects.setScale(1);
  }

  /** Dibuja la vista previa del garaje (panel a la izquierda, coche a la derecha). */
  renderPreview(dt: number): void {
    const p = this.preview;
    if (!p) return;
    p.time += dt;
    const spec = CAR_BODIES[this.previewBodyId];
    if (this.pvAuto) this.pvAngle += dt * 0.5;
    const ang = this.pvAngle;
    p.visual.group.rotation.z = ang;
    for (const f of p.visual.flames) {
      f.visible = true;
      f.scale.set(0.85 + Math.random() * 0.3, 1, 1);
    }
    for (const w of p.visual.wheels) w.rotation.y = -p.time * 6;

    // Todo lo demás del mundo queda oculto.
    for (const c of this.cars) c.visual.group.visible = false;
    this.ball.group.visible = false;
    this.ball.blob.visible = false;
    if (this.pads) this.pads.group.visible = false;

    const fx = this.previewFx;
    fx.pos.set(0, 0, spec.height / 2 + 4);
    fx.quat.set(0, 0, Math.sin(ang / 2), Math.cos(ang / 2));
    fx.boosting = true;
    fx.grounded = true;
    fx.fwdSpeed = 800;
    fx.handbrake = false;
    this.effects.setScale(0.3);
    this.effects.update(dt, [fx], [p.visual], this.ballPos.set(0, 0, 9999), this.trails);
    this.effects.setScale(1);
    this.stadium?.update(dt);

    const pose = this.tmpPose;
    const cp = Math.cos(this.pvPitch) * this.pvDist;
    pose.position.set(
      Math.cos(0.7) * cp,
      Math.sin(0.7) * cp,
      40 + Math.sin(this.pvPitch) * this.pvDist,
    );
    pose.target.set(0, 0, 40);
    pose.fov = 40;
    this.applyPose(pose);
    this.camera.setViewOffset(
      this.width,
      this.height,
      -this.width * 0.17,
      0,
      this.width,
      this.height,
    );
    this.sun.target.position.set(0, 0, 0);
    this.sun.position.copy(this.sun.target.position).addScaledVector(SUN_OFFSET, 2500);
    this.draw(dt);
    this.camera.clearViewOffset();
    for (const c of this.cars) c.visual.group.visible = true;
    this.ball.group.visible = true;
    this.ball.blob.visible = true;
    if (this.pads) this.pads.group.visible = true;
  }

  private applyPose(pose: CameraPose): void {
    this.camera.position.set(pose.position.x, pose.position.z, -pose.position.y);
    this.tv.set(pose.target.x, pose.target.z, -pose.target.y);
    this.camera.lookAt(this.tv);
    if (Math.abs(this.camera.fov - pose.fov) > 0.01) {
      this.camera.fov = pose.fov;
      this.camera.updateProjectionMatrix();
    }
  }

  // ------------------------------------------------------------------ juego

  /**
   * Dibuja un frame. Sin `view`, interpola entre los dos últimos pasos de física y usa la cámara de
   * juego; con `view.frame` dibuja un estado grabado (repetición) y con `view.pose` usa esa cámara.
   */
  render(alpha: number, frameDt: number, view?: RenderView): void {
    const world = this.world;
    if (!world) return;
    const frame = view?.frame;
    this.lastTime += frameDt;
    this.frameCounter++;
    this.renderer.info.reset();

    // Pelota.
    const b = world.ball;
    if (frame) {
      this.ballPos.copy(frame.ballPos);
      this.tq.set(frame.ballQuat.x, frame.ballQuat.y, frame.ballQuat.z, frame.ballQuat.w);
    } else {
      this.ballPos.set(
        b.prevPos.x + (b.pos.x - b.prevPos.x) * alpha,
        b.prevPos.y + (b.pos.y - b.prevPos.y) * alpha,
        b.prevPos.z + (b.pos.z - b.prevPos.z) * alpha,
      );
      this.tq.set(b.prevQuat.x, b.prevQuat.y, b.prevQuat.z, b.prevQuat.w);
      this.tq2.set(b.quat.x, b.quat.y, b.quat.z, b.quat.w);
      this.tq.slerp(this.tq2, alpha);
    }
    if (this.ball.halo) {
      // El halo se intensifica con la velocidad de la pelota.
      const v = world.ball.vel.length();
      const k = Math.min(1, v / 4500);
      (this.ball.halo.material as { opacity: number }).opacity = 0.12 + k * 0.5;
      this.ball.halo.scale.setScalar(BALL.radius * (3.2 + k * 1.2) * this.ballScale);
    }
    this.ball.group.visible = !this.ballHidden;
    this.ball.blob.visible = !this.ballHidden;
    this.ball.group.position.set(this.ballPos.x, this.ballPos.y, this.ballPos.z);
    this.ball.group.quaternion.copy(this.tq);
    this.ball.blob.position.set(this.ballPos.x, this.ballPos.y, 1);
    const height = this.ballPos.z;
    const s = (1 + height / 900) * this.ballScale;
    this.ball.blob.scale.set(s, s, 1);
    (this.ball.blob.material as { opacity: number }).opacity = Math.max(0.15, 0.8 - height / 1800);

    // Coches.
    world.cars.forEach((car, i) => {
      const v = this.cars[i];
      const fx = this.fxCars[i];
      const g = v.visual.group;
      let px: number;
      let py: number;
      let pz: number;
      let demolished: boolean;
      let boosting: boolean;
      let grounded: boolean;
      let steerIn: number;
      let fwdSpeed: number;
      let handbrake = false;
      if (frame) {
        const fc = frame.cars[i];
        px = fc.pos.x;
        py = fc.pos.y;
        pz = fc.pos.z;
        this.tq.set(fc.quat.x, fc.quat.y, fc.quat.z, fc.quat.w);
        demolished = fc.demolished;
        boosting = fc.boosting;
        grounded = fc.grounded;
        steerIn = fc.steer;
        fwdSpeed = fc.forwardSpeed;
      } else {
        px = car.prevPos.x + (car.pos.x - car.prevPos.x) * alpha;
        py = car.prevPos.y + (car.pos.y - car.prevPos.y) * alpha;
        pz = car.prevPos.z + (car.pos.z - car.prevPos.z) * alpha;
        this.tq.set(car.prevQuat.x, car.prevQuat.y, car.prevQuat.z, car.prevQuat.w);
        this.tq2.set(car.quat.x, car.quat.y, car.quat.z, car.quat.w);
        this.tq.slerp(this.tq2, alpha);
        demolished = car.demolished;
        boosting = car.boosting;
        grounded = car.grounded;
        steerIn = car.input.steer;
        fwdSpeed = car.forwardSpeed;
        handbrake = car.input.handbrake;
      }
      g.position.set(px, py, pz);
      g.quaternion.copy(this.tq);
      g.visible = !demolished;
      this.carRenderPos[i].set(px, py, pz);

      // Ruedas: giro por distancia recorrida y dirección visual.
      v.wheelSpin += (fwdSpeed * frameDt) / car.body.model.wheelRadius;
      for (const w of v.visual.wheels) w.rotation.y = -v.wheelSpin;
      const steer = grounded ? -steerIn * 0.45 : 0;
      for (const p of v.visual.steerPivots)
        p.rotation.z += (steer - p.rotation.z) * Math.min(1, frameDt * 14);
      // Llamas (con ciclo de color en la estela arcoíris).
      const flicker = 0.85 + Math.random() * 0.3;
      for (const f of v.visual.flames) {
        f.visible = boosting;
        f.scale.set(flicker, 1, 1);
      }
      if (v.visual.trail === 'rainbow' && boosting) {
        v.visual.flameMaterials[0].color.setHSL((this.lastTime * 0.7) % 1, 1, 0.55);
        v.visual.flameMaterials[2].color.setHSL((this.lastTime * 0.7 + 0.5) % 1, 1, 0.55);
      }
      if (car.id === this.focusCarId) this.carPos.set(px, py, pz);

      // Estado para efectos.
      fx.pos.set(px, py, pz);
      fx.quat.set(this.tq.x, this.tq.y, this.tq.z, this.tq.w);
      fx.boosting = boosting && !demolished;
      fx.grounded = grounded;
      fx.fwdSpeed = fwdSpeed;
      fx.handbrake = handbrake;
      fx.demolished = demolished;
    });

    this.pads?.update();
    this.effects.update(frameDt, this.fxCars, this.visuals, this.ballPos, this.trails);
    this.updateShadows();
    this.stadium?.update(frameDt);

    // Cámara.
    const focus = world.cars[this.focusCarId];
    let pose: CameraPose | null = view?.pose ?? null;
    if (!pose && focus) {
      pose = this.rig.update(frameDt, this.carPos, focus.forward, this.ballPos, focus.boosting);
    }
    if (pose) this.applyPose(pose);

    // Sombras: la cámara de sombra sigue al foco (más densidad de texel que cubrir todo el estadio).
    const sx = view?.pose ? this.ballPos.x : this.carPos.x;
    const sy = view?.pose ? this.ballPos.y : this.carPos.y;
    this.sun.target.position.set(sx, 0, -sy);
    this.sun.position.copy(this.sun.target.position).addScaledVector(SUN_OFFSET, 2500);

    this.debug.update(alpha);
    this.draw(frameDt);
  }

  /** Dibuja la escena por la ruta de post-proceso o directa, según el nivel. */
  private draw(dt: number): void {
    if (this.composer) this.composer.render(dt);
    else this.renderer.render(this.scene, this.camera);
  }

  /** Sombras según el nivel: manchas instanciadas (bajo), sombras de pocos objetos (medio) o todas (alto). */
  private updateShadows(): void {
    const q = this.quality;
    if (q.shadows === 0) {
      const world = this.world;
      if (!world) return;
      let n = 0;
      world.cars.forEach((car, i) => {
        const p = this.carRenderPos[i];
        if (!p || car.demolished) return;
        this.tq.set(
          this.fxCars[i].quat.x,
          this.fxCars[i].quat.y,
          this.fxCars[i].quat.z,
          this.fxCars[i].quat.w,
        );
        this.tv.set(1, 0, 0).applyQuaternion(this.tq);
        this.blobs.set(
          n++,
          p.x,
          p.y,
          p.z,
          Math.atan2(-this.tv.z, this.tv.x),
          car.body.length * 1.5,
          car.body.width * 1.9,
        );
      });
      this.blobs.commit(n);
      return;
    }
    if (q.shadowLite) {
      // Sólo el coche del jugador proyecta sombra y el mapa se actualiza un frame de cada dos.
      this.cars.forEach((c, i) => c.visual.setShadow(i === this.focusCarId));
      this.sun.shadow.needsUpdate = this.frameCounter % 2 === 0;
    }
  }

  /** Proyecta un punto de la simulación a píxeles de pantalla; devuelve false si queda detrás de la cámara. */
  project(x: number, y: number, z: number, out: { x: number; y: number }): boolean {
    this.tv.set(x, z, -y).project(this.camera);
    out.x = (this.tv.x * 0.5 + 0.5) * this.renderer.domElement.clientWidth;
    out.y = (-this.tv.y * 0.5 + 0.5) * this.renderer.domElement.clientHeight;
    return this.tv.z < 1;
  }

  dispose(): void {
    this.arena?.dispose();
    this.stadium?.dispose();
    this.effects.dispose();
    this.blobs.dispose();
    this.pads?.dispose();
    this.composer?.dispose();
    this.renderer.dispose();
  }
}
