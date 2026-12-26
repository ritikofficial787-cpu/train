import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const root = process.cwd();
const distDir = path.join(root, 'dist');
const cacheDir = path.join(root, '.gltf-cache');
const cliPath = path.join(root, 'node_modules', '@gltf-transform', 'cli', 'bin', 'cli.js');

const MAX_UNCOMPRESSED_BYTES = 18 * 1024 * 1024;
const CLOUDFLARE_LIMIT_BYTES = 24 * 1024 * 1024;

// Every GLB model actively loaded by src/assets/assetLoader.js
const USED_GLBS = [
  'assests/wap-4__indian_electric_engine_locomotive.glb',
  'assests/indian_train__interior__exterior.glb',
  'assests/psx-stylized_indian_railway_station_game-ready.glb',
  'assests/3_unique_game-ready_buildings.glb',
  'assests/russian_izba_game_asset_v05.glb',
  'assests/3_concrete_railway_crossings.glb',
  'assests/bridge_road_lowpoly_2.glb',
  'assests/modular_railway_section_part.3_derivative.glb',
  'assests/tree_low_poly_lowpoly.glb',
  'assests/low_poly_big_old_tree_3d_model_free.glb',
  'assests/half-life_2_dr1a_dmu.glb',
  'assests/hlf-life_2_hd-remastered_trains.glb',

  'assests/MORE MODEL/train_-_class_91_power_unit_gner_livery.glb',
  'assests/MORE MODEL/train_-_mark_3_carriage_std_open_rail_blue.glb',
  'assests/MORE MODEL/japan_train_tokyo_metro_ginza_line__low_poly.glb',
  'assests/MORE MODEL/high-speed_train.glb',
  'assests/MORE MODEL/peak_mountain_hiking_trail.glb',
  'assests/MORE MODEL/snow_mountain_road.glb',
  'assests/MORE MODEL/railway_stone_bridge.glb',
  'assests/MORE MODEL/science_fiction_tramtrain_bridge..glb',
  'assests/MORE MODEL/brutalist_building.glb',
  'assests/MORE MODEL/tokyo_scene_gameready.glb',

  'assests/roads and car/asphalt_8_generic_traffic_cars.glb',
  'assests/roads and car/traffic_ai_vehicles_lowpoly.glb',
  'assests/roads and car/10_low_poly_traffic_cars_-_openable_doors.glb',
  'assests/roads and car/source_engine_vehicles.glb',
  'assests/roads and car/rustic_autumn_road.glb',
  'assests/roads and car/mountain_road.glb',
  'assests/roads and car/asphalt_8_-_nevada.glb'
];

function runOptimize(src, dst, texSize = 1024, extra = []) {
  execFileSync(
    process.execPath,
    [
      cliPath,
      'optimize',
      src,
      dst,
      '--compress',
      'draco',
      '--texture-compress',
      'webp',
      '--texture-size',
      String(texSize),
      ...extra
    ],
    { stdio: 'inherit' }
  );
}

for (const rel of USED_GLBS) {
  const src = path.join(root, rel);
  const dst = path.join(distDir, rel);
  if (!fs.existsSync(src)) {
    throw new Error(`[build-deploy] Missing required GLB: ${rel}`);
  }
  fs.mkdirSync(path.dirname(dst), { recursive: true });

  const size = fs.statSync(src).size;
  if (size <= MAX_UNCOMPRESSED_BYTES) {
    fs.copyFileSync(src, dst);
    continue;
  }

  // Use cached compressed GLB if newer than source
  const cached = path.join(cacheDir, rel);
  fs.mkdirSync(path.dirname(cached), { recursive: true });
  const needCompress =
    !fs.existsSync(cached) || fs.statSync(cached).mtimeMs < fs.statSync(src).mtimeMs;

  if (needCompress) {
    console.log(`[build-deploy] Compressing ${rel} (${(size / 1048576).toFixed(1)} MB)...`);
    runOptimize(src, cached, 1024);
    if (fs.statSync(cached).size > CLOUDFLARE_LIMIT_BYTES) {
      console.log(`[build-deploy] Still >24 MB, applying 512px WebP + simplify on ${rel}...`);
      runOptimize(src, cached, 512, ['--simplify', 'true', '--simplify-ratio', '0.55']);
    }
  }
  fs.copyFileSync(cached, dst);
  const finalMb = (fs.statSync(dst).size / 1048576).toFixed(2);
  console.log(`[build-deploy] Ready: ${rel} -> ${finalMb} MB`);
}

// Copy all audio files and manifests
const audioSrc = path.join(root, 'assests', 'audio');
const audioDst = path.join(distDir, 'assests', 'audio');
fs.cpSync(audioSrc, audioDst, { recursive: true });

console.log('[build-deploy] Copied all 29 GLBs (compressed <=24 MB) and assests/audio/ into dist/');
