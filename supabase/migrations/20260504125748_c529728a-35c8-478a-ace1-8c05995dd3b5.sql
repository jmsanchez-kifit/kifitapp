-- Fusionar bloques 1 y 2 en planes que tengan bloque 5 (Potenciación dividida)
DO $$
DECLARE
  plan_rec RECORD;
BEGIN
  FOR plan_rec IN
    SELECT DISTINCT wp.id AS plan_id
    FROM weekly_plans wp
    JOIN exercises e ON e.weekly_plan_id = wp.id
    WHERE EXISTS (
      SELECT 1 FROM exercises e2
      WHERE e2.weekly_plan_id = wp.id AND e2.bloque = 5
    )
  LOOP
    -- Bloque 2 -> 1 (mantener su orden, pero desplazado)
    UPDATE exercises
    SET bloque = 1,
        orden = orden + 100  -- temporal para evitar choques
    WHERE weekly_plan_id = plan_rec.plan_id AND bloque = 2;

    -- Bloques 3,4,5 -> 2,3,4
    UPDATE exercises SET bloque = 2 WHERE weekly_plan_id = plan_rec.plan_id AND bloque = 3;
    UPDATE exercises SET bloque = 3 WHERE weekly_plan_id = plan_rec.plan_id AND bloque = 4;
    UPDATE exercises SET bloque = 4 WHERE weekly_plan_id = plan_rec.plan_id AND bloque = 5;

    -- Recalcular orden del bloque 1 (1..N) por orden actual
    WITH renum AS (
      SELECT id, ROW_NUMBER() OVER (ORDER BY orden) AS new_orden
      FROM exercises
      WHERE weekly_plan_id = plan_rec.plan_id AND bloque = 1
    )
    UPDATE exercises e
    SET orden = renum.new_orden
    FROM renum
    WHERE e.id = renum.id;
  END LOOP;
END $$;