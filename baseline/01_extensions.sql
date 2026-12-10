-- Gerado por scripts/dump-baseline.mjs em 2026-12-10T16:46:15.346Z
-- Origem: saaschurch (estrutura apenas, sem dados de igreja)
-- Baseline 99d7604a656f993c

-- Extensions
create schema if not exists extensions;
create extension if not exists "pg_net" with schema "extensions";
create extension if not exists "pg_trgm" with schema "extensions";
create extension if not exists "pgcrypto" with schema "extensions";
create extension if not exists "uuid-ossp" with schema "extensions";

-- Schemas
create schema if not exists "app";
