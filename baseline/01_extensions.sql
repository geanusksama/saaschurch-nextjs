-- Gerado por scripts/dump-baseline.mjs em 2026-12-03T12:22:38.239Z
-- Origem: saaschurch (estrutura apenas, sem dados de igreja)
-- Baseline 1cfa4027bf46ec50

-- Extensions
create schema if not exists extensions;
create extension if not exists "pg_trgm" with schema "extensions";
create extension if not exists "pgcrypto" with schema "extensions";
create extension if not exists "uuid-ossp" with schema "extensions";

-- Schemas
create schema if not exists "app";
