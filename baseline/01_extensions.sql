-- Gerado por scripts/dump-baseline.mjs em 2026-12-05T18:11:41.475Z
-- Origem: saaschurch (estrutura apenas, sem dados de igreja)
-- Baseline a8f97ca063142d20

-- Extensions
create schema if not exists extensions;
create extension if not exists "pg_net" with schema "extensions";
create extension if not exists "pg_trgm" with schema "extensions";
create extension if not exists "pgcrypto" with schema "extensions";
create extension if not exists "uuid-ossp" with schema "extensions";

-- Schemas
create schema if not exists "app";
