
-- Revoke EXECUTE from anon/public on sensitive SECURITY DEFINER functions
REVOKE EXECUTE ON FUNCTION public.create_reward_redemption_token(uuid) FROM anon, public;
REVOKE EXECUTE ON FUNCTION public.is_coach_of_member(uuid, uuid) FROM anon, public;
REVOKE EXECUTE ON FUNCTION public.recompute_user_rewards(uuid) FROM anon, public;
REVOKE EXECUTE ON FUNCTION public.redeem_reward_token(text, text) FROM anon, public;
REVOKE EXECUTE ON FUNCTION public.trigger_recompute_rewards() FROM anon, public;

-- Fix mutable search_path on helper functions
ALTER FUNCTION public._generate_random_code(integer) SET search_path = public;
ALTER FUNCTION public.update_updated_at_column() SET search_path = public;

-- Add INSERT/DELETE policies for wearable_oauth_states (owner-scoped)
CREATE POLICY "Usuario crea sus oauth states"
ON public.wearable_oauth_states
FOR INSERT TO authenticated
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Usuario borra sus oauth states"
ON public.wearable_oauth_states
FOR DELETE TO authenticated
USING (auth.uid() = user_id);
