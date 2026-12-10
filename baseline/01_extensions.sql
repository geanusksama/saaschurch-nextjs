-- Gerado por scripts/dump-baseline.mjs em 2026-12-10T14:25:57.856Z
-- Origem: saaschurch (estrutura apenas, sem dados de igreja)
-- Baseline ccfd6fef1fd0c4cb

-- Extensions
create schema if not exists extensions;
create extension if not exists "pg_net" with schema "extensions";
create extension if not exists "pg_trgm" with schema "extensions";
create extension if not exists "pgcrypto" with schema "extensions";
create extension if not exists "uuid-ossp" with schema "extensions";

-- Schemas
create schema if not exists "app";
