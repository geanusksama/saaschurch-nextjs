-- Gerado por scripts/dump-baseline.mjs em 2026-12-10T18:17:56.427Z
-- Origem: saaschurch (estrutura apenas, sem dados de igreja)
-- Baseline a9ea9eea8ae9c126

-- Extensions
create schema if not exists extensions;
create extension if not exists "pg_net" with schema "extensions";
create extension if not exists "pg_trgm" with schema "extensions";
create extension if not exists "pgcrypto" with schema "extensions";
create extension if not exists "uuid-ossp" with schema "extensions";

-- Schemas
create schema if not exists "app";
