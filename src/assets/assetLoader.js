import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import {
  normalizeModel,
  mergeByMaterial,
  extractNamedSubmodels
} from './modelNormalizer.js';

const ASSET_PATHS = {
  // Primary Rolling Stock & Stations
  wap4: './assests/wap-4__indian_electric_engine_locomotive.glb',
  coach: './assests/indian_train__interior__exterior.glb',
  station: './assests/psx-stylized_indian_railway_station_game-ready.glb',
  tokyoStation: './assests/MORE MODEL/tokyo_station_a.glb',

  // Additional Trains & Freight for Yards / Stations
  class91: './assests/MORE MODEL/train_-_class_91_power_unit_gner_livery.glb',
  mark3: './assests/MORE MODEL/train_-_mark_3_carriage_std_open_rail_blue.glb',
  ginzaTrain: './assests/MORE MODEL/japan_train_tokyo_metro_ginza_line__low_poly.glb',
  highSpeedTrain: './assests/MORE MODEL/high-speed_train.glb',
  hl2Dmu: './assests/half-life_2_dr1a_dmu.glb',
  hl2Freight: './assests/hlf-life_2_hd-remastered_trains.glb',

  // Mountains & Snow Mountains
  peakMountain: './assests/MORE MODEL/peak_mountain_hiking_trail.glb',
  snowMountain: './assests/MORE MODEL/snow_mountain_road.glb',

  // Bridges & Crossings
  stoneBridge: './assests/MORE MODEL/railway_stone_bridge.glb',
  tramBridge: './assests/MORE MODEL/science_fiction_tramtrain_bridge..glb',
  roadBridge: './assests/bridge_road_lowpoly_2.glb',
  crossing: './assests/3_concrete_railway_crossings.glb',
  railSection: './assests/modular_railway_section_part.3_derivative.glb',

  // Buildings & Cities
  buildingsPack: './assests/3_unique_game-ready_buildings.glb',
  izba: './assests/russian_izba_game_asset_v05.glb',
  brutalist: './assests/MORE MODEL/brutalist_building.glb',
  tokyoScene: './assests/MORE MODEL/tokyo_scene_gameready.glb',
  nycCity: './assests/MORE MODEL/generated_nyc_city.glb',
  lightsScene: './assests/MORE MODEL/lights_shining_in_darkness.glb',

  // Trees
  treeLowPoly: './assests/tree_low_poly_lowpoly.glb',
  treeOld: './assests/low_poly_big_old_tree_3d_model_free.glb',

  // Roads & Cars Folder
  asphalt8Cars: './assests/roads and car/asphalt_8_generic_traffic_cars.glb',
  lowpolyTrafficCars: './assests/roads and car/traffic_ai_vehicles_lowpoly.glb',
  openableCars: './assests/roads and car/10_low_poly_traffic_cars_-_openable_doors.glb',
  sourceVehicles: './assests/roads and car/source_engine_vehicles.glb',
  rusticTerrain: './assests/roads and car/rustic_autumn_road.glb',
  mountainRoad: './assests/roads and car/mountain_road.glb',
  nevadaDesert: './assests/roads and car/asphalt_8_-_nevada.glb'
};

export class AssetLibrary {
  constructor() {
    this.loader = new GLTFLoader();
    const dracoLoader = new DRACOLoader();
    dracoLoader.setDecoderPath('./draco/');
    this.loader.setDRACOLoader(dracoLoader);
    // Register fallback plugin so KHR_materials_pbrSpecularGlossiness GLBs load cleanly
    this.loader.register(() => ({
      name: 'KHR_materials_pbrSpecularGlossiness',
      getMaterialType: () => THREE.MeshStandardMaterial,
      extendParams: (materialParams, materialDef, parser) => {
        const ext = materialDef.extensions?.KHR_materials_pbrSpecularGlossiness;
        if (!ext) return Promise.resolve();
        if (ext.diffuseFactor) {
          materialParams.color = new THREE.Color().fromArray(ext.diffuseFactor);
        }
        materialParams.roughness = ext.glossinessFactor !== undefined ? 1 - ext.glossinessFactor : 0.6;
        materialParams.metalness = 0.2;
        if (ext.diffuseTexture) {
          return parser.assignTexture(materialParams, 'map', ext.diffuseTexture);
        }
        return Promise.resolve();
      }
    }));

    this.models = {};
    this.stats = {
      totalConfigured: Object.keys(ASSET_PATHS).length,
      loaded: [],
      failed: []
    };
  }

  async loadAll(onProgress) {
    const entries = Object.entries(ASSET_PATHS);
    let completed = 0;
    const raw = {};

    // Load in batches of 4 to avoid saturating browser memory/connections
    const batchSize = 4;
    for (let i = 0; i < entries.length; i += batchSize) {
      const batch = entries.slice(i, i + batchSize);
      const results = await Promise.all(
        batch.map(([key, path]) =>
          new Promise((resolve) => {
            this.loader.load(
              path,
              (gltf) => {
                completed++;
                this.stats.loaded.push(key);
                onProgress?.(completed / entries.length, key, path);
                resolve({ key, gltf });
              },
              undefined,
              (err) => {
                console.warn(`[AssetLibrary] Failed to load ${path}:`, err);
                completed++;
                this.stats.failed.push({ key, path, error: err?.message || 'Load error' });
                onProgress?.(completed / entries.length, key, path);
                resolve({ key, gltf: null });
              }
            );
          })
        )
      );
      for (const r of results) {
        if (r.gltf) raw[r.key] = r.gltf.scene;
      }
    }

    this._prepareModels(raw);
    return this.models;
  }

  _prepareModels(raw) {
    // 1. Player WAP-4 Locomotive (merge 71 meshes -> 4 draw calls!)
    if (raw.wap4) {
      const mergedWap4 = mergeByMaterial(raw.wap4);
      this.models.wap4 = normalizeModel(mergedWap4, {
        scale: 1.15,
        centerXZ: true,
        groundY: true
      });
    }

    // 2. Player Passenger Coach (merge 105 meshes -> 8 draw calls!)
    if (raw.coach) {
      raw.coach.traverse((obj) => {
        if (obj.isMesh && obj.material && obj.material.name === 'Outside' && !obj.material.map) {
          obj.material = new THREE.MeshStandardMaterial({
            color: new THREE.Color('#1d4ed8'),
            roughness: 0.45,
            metalness: 0.25,
            side: THREE.DoubleSide
          });
        }
      });
      const mergedCoach = mergeByMaterial(raw.coach);
      this.models.coach = normalizeModel(mergedCoach, {
        scale: 0.88,
        centerXZ: true,
        groundY: true
      });
    }

    // 3. PSX Indian Railway Station
    if (raw.station) {
      raw.station.traverse((obj) => {
        if (!obj.isMesh) return;
        const mname = (obj.material?.name || '').toLowerCase();
        if (
          mname.includes('train_') ||
          mname.includes('main_engine') ||
          mname.includes('coach_no') ||
          mname.includes('window')
        ) {
          obj.visible = false;
        }
      });
      this.models.station = normalizeModel(raw.station, {
        scale: 1,
        rotateY: Math.PI / 2,
        centerXZ: true,
        groundY: true
      });
    }

    // 4. Tokyo Station A (Major City Junction Building)
    if (raw.tokyoStation) {
      this.models.tokyoStation = normalizeModel(raw.tokyoStation, {
        targetMaxDim: 68,
        centerXZ: true,
        groundY: true,
        convertUnlit: true
      });
    }

    // 5. Class 91 Locomotive & Mark 3 Carriage (merge meshes for fast AI/siding rendering)
    if (raw.class91) {
      this.models.class91 = normalizeModel(mergeByMaterial(raw.class91), {
        targetHeightY: 4.2,
        centerXZ: true,
        groundY: true,
        castShadow: false
      });
    }
    if (raw.mark3) {
      this.models.mark3 = normalizeModel(mergeByMaterial(raw.mark3), {
        targetHeightY: 4.0,
        centerXZ: true,
        groundY: true,
        castShadow: false
      });
    }

    // 6. Ginza Line Metro (scale by height ~3.9m so it's full train size, not 0.78m!)
    if (raw.ginzaTrain) {
      this.models.ginzaTrain = normalizeModel(raw.ginzaTrain, {
        targetHeightY: 3.9,
        rotateY: Math.PI / 2,
        centerXZ: true,
        groundY: true
      });
    }

    // 7. High-Speed Train (hide ground/track Plane_1, scale by height ~4.1m)
    if (raw.highSpeedTrain) {
      raw.highSpeedTrain.traverse((o) => {
        if (o.name && o.name.toLowerCase().startsWith('plane')) {
          o.visible = false;
        }
      });
      this.models.highSpeedTrain = normalizeModel(raw.highSpeedTrain, {
        targetHeightY: 4.1,
        centerXZ: true,
        groundY: true
      });
    }

    // 8. HL2 DR1A DMU (full train height ~4.1m)
    if (raw.hl2Dmu) {
      const dmuParts = extractNamedSubmodels(raw.hl2Dmu, [
        'train_passenger_locomotive_ref',
        'train_passenger_coach_ref'
      ]);
      this.models.dmuLoco = dmuParts.train_passenger_locomotive_ref
        ? normalizeModel(dmuParts.train_passenger_locomotive_ref, { targetHeightY: 4.1 })
        : null;
      this.models.dmuCoach = dmuParts.train_passenger_coach_ref
        ? normalizeModel(dmuParts.train_passenger_coach_ref, { targetHeightY: 4.0 })
        : null;
    }

    // 9. HL2 Freight (tanker & boxcar at ~4.0m height)
    if (raw.hl2Freight) {
      const freightParts = extractNamedSubmodels(raw.hl2Freight, [
        'train_tanker_ref',
        'train_boxcar_ref'
      ]);
      this.models.freightTanker = freightParts.train_tanker_ref
        ? normalizeModel(freightParts.train_tanker_ref, { targetHeightY: 4.0 })
        : null;
      this.models.freightBoxcar = freightParts.train_boxcar_ref
        ? normalizeModel(freightParts.train_boxcar_ref, { targetHeightY: 4.0 })
        : null;
    }

    // 10. Mountains & Snow Mountains
    if (raw.peakMountain) {
      this.models.peakMountain = normalizeModel(raw.peakMountain, {
        targetMaxDim: 165,
        centerXZ: true,
        groundY: true
      });
    }
    if (raw.snowMountain) {
      this.models.snowMountain = normalizeModel(raw.snowMountain, {
        targetMaxDim: 185,
        centerXZ: true,
        groundY: true
      });
    }

    // 11. Bridges & Crossings
    if (raw.stoneBridge) {
      this.models.stoneBridge = normalizeModel(raw.stoneBridge, {
        scale: 1.25,
        rotateY: Math.PI / 2,
        centerXZ: true,
        groundY: true
      });
    }
    if (raw.tramBridge) {
      this.models.tramBridge = normalizeModel(raw.tramBridge, {
        scale: 0.9,
        rotateY: Math.PI / 2,
        centerXZ: true,
        groundY: true
      });
    }
    if (raw.roadBridge) {
      this.models.roadBridge = normalizeModel(raw.roadBridge, {
        scale: 0.07,
        centerXZ: true,
        groundY: true
      });
    }
    if (raw.crossing) {
      this.models.crossing = normalizeModel(raw.crossing, {
        scale: 0.65,
        centerXZ: true,
        groundY: true,
        convertUnlit: true
      });
    }
    if (raw.railSection) {
      const rails = extractNamedSubmodels(raw.railSection, [
        'rail_intersection_straight',
        'rail_intersection_turn'
      ]);
      this.models.railStraight = rails.rail_intersection_straight;
      this.models.railTurn = rails.rail_intersection_turn;
    }

    // 12. Buildings & Cities
    if (raw.buildingsPack) {
      const extracted = extractNamedSubmodels(raw.buildingsPack, [
        'schoolhouse N7',
        'small gas station',
        'townnet-garage'
      ]);
      this.models.buildings = Object.values(extracted);
    } else {
      this.models.buildings = [];
    }

    if (raw.brutalist) {
      this.models.brutalist = normalizeModel(raw.brutalist, {
        scale: 1.1,
        centerXZ: true,
        groundY: true
      });
      this.models.buildings.push(this.models.brutalist);
    }

    if (raw.izba) {
      this.models.izba = normalizeModel(mergeByMaterial(raw.izba), {
        scale: 0.85,
        centerXZ: true,
        groundY: true,
        castShadow: false
      });
    }

    if (raw.tokyoScene) {
      this.models.tokyoScene = normalizeModel(raw.tokyoScene, {
        scale: 0.55,
        centerXZ: true,
        groundY: true
      });
    }

    if (raw.nycCity) {
      this.models.nycCity = normalizeModel(raw.nycCity, {
        targetMaxDim: 140,
        centerXZ: true,
        groundY: true
      });
    }

    if (raw.lightsScene) {
      this.models.lightsScene = normalizeModel(raw.lightsScene, {
        targetMaxDim: 38,
        centerXZ: true,
        groundY: true
      });
    }

    // 13. Trees
    if (raw.treeLowPoly) {
      const trees = extractNamedSubmodels(raw.treeLowPoly, ['Tree 1', 'Tree 2']);
      this.models.trees = Object.values(trees).map((t) =>
        normalizeModel(t, { alphaTestFoliage: true, centerXZ: true, groundY: true })
      );
    } else {
      this.models.trees = [];
    }

    if (raw.treeOld) {
      const merged = mergeByMaterial(raw.treeOld);
      this.models.treeOld = normalizeModel(merged, {
        scale: 16,
        centerXZ: true,
        groundY: true,
        alphaTestFoliage: true
      });
    }

    // 14. Roads & Cars Assets
    this.models.cars = [];

    if (raw.asphalt8Cars) {
      const carNames = [
        'traffic_car1_nonwreck',
        'traffic_economy_nonwreck',
        'traffic_generictaxi_nonwreck',
        'traffic_suv_nonwreck',
        'traffic_pickup_nonwreck',
        'traffic_police_nonwreck',
        'traffic_bus_nonwreck',
        'traffic_truck_nonwreck'
      ];
      const extracted = extractNamedSubmodels(raw.asphalt8Cars, carNames);
      for (const [name, model] of Object.entries(extracted)) {
        const isLarge = name.includes('bus') || name.includes('truck');
        const box = new THREE.Box3().setFromObject(model);
        const sz = box.getSize(new THREE.Vector3());
        const rotY = sz.x > sz.z ? Math.PI / 2 : 0;
        this.models.cars.push(
          normalizeModel(model, { targetHeightY: isLarge ? 2.9 : 1.55, rotateY: rotY })
        );
      }
    }

    if (raw.lowpolyTrafficCars) {
      const lpNames = [
        'BodyAmbulance',
        'BodyBus',
        'BodyCityBus',
        'BodyPoliceSedan',
        'BodyPost_Van_Low',
        'BodyRdServTruck'
      ];
      const extracted = extractNamedSubmodels(raw.lowpolyTrafficCars, lpNames);
      for (const [name, model] of Object.entries(extracted)) {
        const isLarge = name.includes('Bus') || name.includes('Truck');
        const box = new THREE.Box3().setFromObject(model);
        const sz = box.getSize(new THREE.Vector3());
        const rotY = sz.x > sz.z ? Math.PI / 2 : 0;
        this.models.cars.push(
          normalizeModel(model, { targetHeightY: isLarge ? 3.0 : 1.65, rotateY: rotY })
        );
      }
    }

    if (raw.openableCars) {
      const opNames = ['Car 01 F', 'Car 02 F', 'Car 03 F', 'Car 04 F', 'Car 05 F'];
      const extracted = extractNamedSubmodels(raw.openableCars, opNames);
      for (const model of Object.values(extracted)) {
        const box = new THREE.Box3().setFromObject(model);
        const sz = box.getSize(new THREE.Vector3());
        const rotY = sz.x > sz.z ? Math.PI / 2 : 0;
        this.models.cars.push(normalizeModel(model, { targetHeightY: 1.55, rotateY: rotY }));
      }
    }

    if (raw.sourceVehicles) {
      this.models.sourceVehicles = normalizeModel(raw.sourceVehicles, {
        targetHeightY: 2.1,
        centerXZ: true,
        groundY: true
      });
    }

    // Rustic Autumn Terrain with road & highway guardrails hidden so tracks stay clean
    if (raw.rusticTerrain) {
      raw.rusticTerrain.traverse((o) => {
        const n = (o.name || '').toLowerCase();
        if (n.includes('road') || n.includes('highway_rail')) {
          o.visible = false;
        }
      });
      this.models.rusticTerrain = normalizeModel(raw.rusticTerrain, {
        targetMaxDim: 150,
        centerXZ: true,
        groundY: true
      });
    }

    if (raw.mountainRoad) {
      this.models.mountainRoad = normalizeModel(raw.mountainRoad, {
        targetMaxDim: 145,
        centerXZ: true,
        groundY: true
      });
    }

    // Extract clean Nevada desert canyon terrain & rocks (removing all road, asphalt, sky & airplane meshes)
    if (raw.nevadaDesert) {
      const canyonGroup = new THREE.Group();
      const areaNames = [
        'nev_area_01a_nev_land_dustGravel',
        'nev_area_01b_nev_land_gravell_Vegetation',
        'nev_area_01a_levelshapes_rock1',
        'nev_area_01a_levelshapes_rockMoi1',
        'nev_area_01a_levelshapes_nev_prop_rocks_commonset',
        'nev_area_01b_levelshapes_nev_garomba01',
        'nev_area_01b_levelshapes_nev_garomba02',
        'nev_area_01b_levelshapes_nev_atlas_vegetation'
      ];
      const extracted = extractNamedSubmodels(raw.nevadaDesert, areaNames);
      const props = [];
      for (const [key, m] of Object.entries(extracted)) {
        // Hide any nested road/asphalt submesh just in case
        m.traverse((o) => {
          const n = (o.name || '').toLowerCase();
          if (n.includes('road') || n.includes('asphalt') || n.includes('shader')) {
            o.visible = false;
          }
        });
        if (key.includes('nev_land')) {
          canyonGroup.add(normalizeModel(m, { targetMaxDim: 140, centerXZ: true, groundY: true }));
        } else {
          props.push(normalizeModel(m, { targetMaxDim: 26, centerXZ: true, groundY: true }));
        }
      }
      this.models.nevadaTerrain = canyonGroup.children.length > 0 ? canyonGroup : null;
      this.models.desertProps = props;
    } else {
      this.models.nevadaTerrain = null;
      this.models.desertProps = [];
    }
  }
}
