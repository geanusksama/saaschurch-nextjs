-- Gerado por scripts/dump-baseline.mjs em 2026-12-10T18:55:21.315Z
-- Origem: saaschurch (estrutura apenas, sem dados de igreja)
-- Baseline 48002c7281ecd5ec

-- Extensions
create schema if not exists extensions;
create extension if not exists "pg_net" with schema "extensions";
create extension if not exists "pg_trgm" with schema "extensions";
create extension if not exists "pgcrypto" with schema "extensions";
create extension if not exists "uuid-ossp" with schema "extensions";

-- Schemas
create schema if not exists "app";
