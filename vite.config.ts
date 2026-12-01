/**
 * [INPUT]: 依赖 vite 的 defineConfig
 * [OUTPUT]: 对外提供 Vite 构建配置
 * [POS]: 项目构建入口；base 取相对路径，dist/ 可放进任意子目录或 U 盘离线播放
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */

import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  build: { target: 'es2022', chunkSizeWarningLimit: 1024 },
  server: { host: '127.0.0.1', port: 5173 },
  preview: { host: '127.0.0.1', port: 4173 },
});
