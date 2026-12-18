-- Rôles et bases de A.5.1 ; les mots de passe viennent de fichiers montés, jamais du dépôt.
\set ON_ERROR_STOP on
\set owner_pw `cat /run/secrets/pg_owner_password`
\set app_pw `cat /run/secrets/pg_app_password`

CREATE ROLE aziz_owner LOGIN NOSUPERUSER NOBYPASSRLS NOCREATEROLE NOCREATEDB PASSWORD :'owner_pw';
CREATE ROLE aziz_prov  NOLOGIN NOSUPERUSER BYPASSRLS CREATEROLE NOCREATEDB;
CREATE ROLE aziz_app   LOGIN NOSUPERUSER NOBYPASSRLS NOCREATEROLE NOCREATEDB NOINHERIT PASSWORD :'app_pw';
GRANT aziz_prov TO aziz_app WITH INHERIT FALSE, SET TRUE;
CREATE DATABASE aziz_cell OWNER aziz_owner;
CREATE DATABASE aziz_global OWNER aziz_owner;
-- piggy: base keycloak au compte postgres en développement ; rôle dédié quand P5 pose la grappe
CREATE DATABASE keycloak;

\connect aziz_cell
REVOKE ALL ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO aziz_app, aziz_prov;
GRANT CREATE ON DATABASE aziz_cell TO aziz_prov;

\connect aziz_global
REVOKE ALL ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO aziz_app, aziz_prov;
