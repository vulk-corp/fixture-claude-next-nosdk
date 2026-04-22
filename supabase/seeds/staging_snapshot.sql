--
-- PostgreSQL database dump
--

-- Dumped from database version 17.6
-- Dumped by pg_dump version 18.3

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET transaction_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Name: public; Type: SCHEMA; Schema: -; Owner: -
--

CREATE SCHEMA IF NOT EXISTS public;


--
-- Name: SCHEMA public; Type: COMMENT; Schema: -; Owner: -
--

COMMENT ON SCHEMA public IS 'standard public schema';


--
-- Name: handle_new_user(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.handle_new_user() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
BEGIN
  INSERT INTO public.profiles (id)
  VALUES (NEW.id);
  RETURN NEW;
END;
$$;


--
-- Name: rls_auto_enable(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.rls_auto_enable() RETURNS event_trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $$
DECLARE
  cmd record;
BEGIN
  FOR cmd IN
    SELECT *
    FROM pg_event_trigger_ddl_commands()
    WHERE command_tag IN ('CREATE TABLE', 'CREATE TABLE AS', 'SELECT INTO')
      AND object_type IN ('table','partitioned table')
  LOOP
     IF cmd.schema_name IS NOT NULL AND cmd.schema_name IN ('public') AND cmd.schema_name NOT IN ('pg_catalog','information_schema') AND cmd.schema_name NOT LIKE 'pg_toast%' AND cmd.schema_name NOT LIKE 'pg_temp%' THEN
      BEGIN
        EXECUTE format('alter table if exists %s enable row level security', cmd.object_identity);
        RAISE LOG 'rls_auto_enable: enabled RLS on %', cmd.object_identity;
      EXCEPTION
        WHEN OTHERS THEN
          RAISE LOG 'rls_auto_enable: failed to enable RLS on %', cmd.object_identity;
      END;
     ELSE
        RAISE LOG 'rls_auto_enable: skip % (either system schema or not in enforced list: %.)', cmd.object_identity, cmd.schema_name;
     END IF;
  END LOOP;
END;
$$;


SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: magasins; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.magasins (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    nom text NOT NULL,
    actif boolean DEFAULT true,
    created_at timestamp with time zone DEFAULT now()
);


--
-- Name: profiles; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.profiles (
    id uuid NOT NULL,
    nom text,
    prenom text,
    role text DEFAULT 'directeur'::text NOT NULL,
    actif boolean DEFAULT true,
    created_at timestamp with time zone DEFAULT now(),
    CONSTRAINT profiles_role_check CHECK ((role = ANY (ARRAY['admin'::text, 'directeur'::text])))
);


--
-- Name: user_magasins; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.user_magasins (
    user_id uuid NOT NULL,
    magasin_id uuid NOT NULL
);


--
-- Name: v_users_magasins; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.v_users_magasins AS
 SELECT p.id,
    p.nom,
    p.prenom,
    p.role,
    p.actif,
    p.created_at,
    u.email,
    u.last_sign_in_at,
    u.invited_at,
    COALESCE(json_agg(json_build_object('id', m.id, 'nom', m.nom) ORDER BY m.nom) FILTER (WHERE (m.id IS NOT NULL)), '[]'::json) AS magasins
   FROM (((public.profiles p
     JOIN auth.users u ON ((u.id = p.id)))
     LEFT JOIN public.user_magasins um ON ((um.user_id = p.id)))
     LEFT JOIN public.magasins m ON ((m.id = um.magasin_id)))
  GROUP BY p.id, p.nom, p.prenom, p.role, p.actif, p.created_at, u.email, u.last_sign_in_at, u.invited_at;


--
-- Name: magasins magasins_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.magasins
    ADD CONSTRAINT magasins_pkey PRIMARY KEY (id);


--
-- Name: profiles profiles_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.profiles
    ADD CONSTRAINT profiles_pkey PRIMARY KEY (id);


--
-- Name: user_magasins user_magasins_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_magasins
    ADD CONSTRAINT user_magasins_pkey PRIMARY KEY (user_id, magasin_id);


--
-- Name: profiles profiles_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.profiles
    ADD CONSTRAINT profiles_id_fkey FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE;


--
-- Name: user_magasins user_magasins_magasin_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_magasins
    ADD CONSTRAINT user_magasins_magasin_id_fkey FOREIGN KEY (magasin_id) REFERENCES public.magasins(id) ON DELETE CASCADE;


--
-- Name: user_magasins user_magasins_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_magasins
    ADD CONSTRAINT user_magasins_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: profiles admin_all_profiles; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY admin_all_profiles ON public.profiles TO authenticated USING ((( SELECT profiles_1.role
   FROM public.profiles profiles_1
  WHERE (profiles_1.id = auth.uid())) = 'admin'::text));


--
-- Name: user_magasins admin_all_user_magasins; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY admin_all_user_magasins ON public.user_magasins TO authenticated USING ((( SELECT profiles.role
   FROM public.profiles
  WHERE (profiles.id = auth.uid())) = 'admin'::text));


--
-- Name: magasins admin_write_magasins; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY admin_write_magasins ON public.magasins TO authenticated USING ((( SELECT profiles.role
   FROM public.profiles
  WHERE (profiles.id = auth.uid())) = 'admin'::text));


--
-- Name: magasins authenticated_read_magasins; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY authenticated_read_magasins ON public.magasins FOR SELECT TO authenticated USING (true);


--
-- Name: magasins; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.magasins ENABLE ROW LEVEL SECURITY;

--
-- Name: profiles; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

--
-- Name: user_magasins; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.user_magasins ENABLE ROW LEVEL SECURITY;

--
-- Name: user_magasins user_own_magasins; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY user_own_magasins ON public.user_magasins FOR SELECT TO authenticated USING ((user_id = auth.uid()));


--
-- Name: profiles user_own_profile; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY user_own_profile ON public.profiles FOR SELECT TO authenticated USING ((id = auth.uid()));


--
-- PostgreSQL database dump complete
--


