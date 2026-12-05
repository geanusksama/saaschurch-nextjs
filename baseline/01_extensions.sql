-- Gerado por scripts/dump-baseline.mjs em 2026-12-05T00:52:43.987Z
-- Origem: saaschurch (estrutura apenas, sem dados de igreja)
-- Baseline 9662c7a384d15bf3

-- Extensions
create schema if not exists extensions;
create extension if not exists "pg_net" with schema "extensions";
create extension if not exists "pg_trgm" with schema "extensions";
create extension if not exists "pgcrypto" with schema "extensions";
create extension if not exists "uuid-ossp" with schema "extensions";

-- Schemas
create schema if not exists "app";
