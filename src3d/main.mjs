// Chủ sở hữu: Feature-Agent. Điểm vào bundle 3D: esbuild gói thành IIFE gán window.O3D (PLAN 10.1).
import * as THREE from 'three'
import * as engine from './engine.mjs'
window.O3D = { ...engine, THREE }
