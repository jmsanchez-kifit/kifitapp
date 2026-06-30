
-- Table for editable info section cards
CREATE TABLE public.info_cards (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  section TEXT NOT NULL DEFAULT 'general',
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  emoji TEXT DEFAULT '📌',
  orden INTEGER NOT NULL DEFAULT 0,
  is_published BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.info_cards ENABLE ROW LEVEL SECURITY;

-- Admins can manage all cards
CREATE POLICY "Admins can manage info cards"
ON public.info_cards
FOR ALL
TO authenticated
USING (has_role(auth.uid(), 'admin'::app_role))
WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

-- Anyone authenticated can view published cards
CREATE POLICY "Anyone can view published info cards"
ON public.info_cards
FOR SELECT
TO authenticated
USING (is_published = true OR has_role(auth.uid(), 'admin'::app_role));

-- Trigger for updated_at
CREATE TRIGGER update_info_cards_updated_at
BEFORE UPDATE ON public.info_cards
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- Seed default content
INSERT INTO public.info_cards (section, title, content, emoji, orden) VALUES
-- Sobrecarga progresiva
('sobrecarga', '¿Qué es la sobrecarga progresiva?', 'Es el principio fundamental del entrenamiento que consiste en aumentar gradualmente el estrés sobre el cuerpo para generar adaptaciones. Sin sobrecarga, el cuerpo no tiene razón para cambiar.', '💪', 0),
('sobrecarga', '¿Por qué es importante registrar tu entrenamiento?', 'Llevar un registro te permite saber exactamente cuánto peso levantaste y cuántas repeticiones hiciste. Sin estos datos, es imposible saber si estás progresando. El registro es tu mapa hacia la mejora.', '📝', 1),
('sobrecarga', 'Formas de progresar', '📈 **Más peso:** Aumentar la carga en el mismo rango de repeticiones\n🔁 **Más repeticiones:** Hacer más reps con el mismo peso\n📦 **Más series:** Agregar una serie extra al ejercicio\n⏱️ **Menos descanso:** Reducir el tiempo entre series\n🎯 **Mejor técnica:** Ejecutar el movimiento con más control y rango', '🚀', 2),
-- Nutrición
('nutricion', 'Proteína', '1.6-2.2g por kg de peso corporal al día para mantener y desarrollar músculo.', '🥩', 0),
('nutricion', 'Carbohidratos', 'Tu principal fuente de energía. Priorízalos alrededor del entrenamiento.', '🍚', 1),
('nutricion', 'Grasas saludables', 'Esenciales para hormonas. No las elimines, aprox 0.8-1g por kg.', '🥑', 2),
('nutricion', 'Hidratación', 'Mínimo 2-3L de agua diarios. Más si entrenas intenso o hace calor.', '💧', 3),
-- Sueño
('sueno', '7-9 horas', 'El rango ideal para adultos. El músculo se repara mientras duermes.', '🛏️', 0),
('sueno', 'Horario consistente', 'Acostarte y levantarte a la misma hora mejora la calidad del sueño.', '🌙', 1),
('sueno', 'Sin pantallas', 'Evita pantallas 30-60 min antes de dormir. La luz azul altera el ritmo circadiano.', '📱', 2),
('sueno', 'Habitación fresca', 'Temperatura ideal entre 18-20°C. El cuerpo necesita enfriarse para dormir bien.', '🧊', 3);
