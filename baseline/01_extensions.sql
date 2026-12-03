-- Gerado por scripts/dump-baseline.mjs em 2026-12-03T03:48:07.735Z
-- Origem: saaschurch (estrutura apenas, sem dados de igreja)
-- Baseline ab03949a32cf5d2e

-- Extensions
create schema if not exists extensions;
create extension if not exists "pg_trgm" with schema "extensions";
create extension if not exists "pgcrypto" with schema "extensions";
create extension if not exists "uuid-ossp" with schema "extensions";

-- Schemas
create schema if not exists "app";
