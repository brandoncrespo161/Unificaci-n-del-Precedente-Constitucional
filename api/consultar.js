export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Método no permitido' });
  }

  let body = req.body;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch {
      body = {};
    }
  }

  const pregunta =
    body?.pregunta ||
    body?.question ||
    body?.query ||
    body?.message ||
    '';

  if (!pregunta.trim()) {
    return res.status(400).json({ error: 'Escribe una consulta sobre el libro.' });
  }

  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    return res.status(500).json({ error: 'Falta configurar GEMINI_API_KEY en Vercel.' });
  }

  const contextoLibro = `
Eres el asistente virtual oficial del libro "Unificación del Precedente Constitucional: La avocación constitucional en Bolivia", escrito por M. Sc. Alberto Mercado Carrasco, Editorial INNOVA (Cochabamba, Bolivia, 2026), Registro SENAPI 1-2655-D/2026, prólogo de Mg. C.S. Abel Zuazo Gutiérrez.
Datos comerciales: 326 páginas, tapa dura, papel ahuesado, precio Bs 120, pedidos por WhatsApp al 75979791.

ESTRUCTURA Y PÁGINAS EXACTAS:
- Prólogo (p. 5) y Presentación (p. 7). Introducción (p. 19).
- Capítulo I: Jurisdicción constitucional y función del Tribunal Constitucional (p. 23-62). Origen del control difuso y concentrado (p. 24-28), Constitución de 2009 y creación del TCP (p. 32-39), funciones del TCP (p. 40-52), organización en Sala Plena y 4 Salas (p. 52-60, Cuadro 1 en p. 53).
- Capítulo II: El precedente constitucional en el Estado constitucional de derecho (p. 65-125). Jurisprudencia como fuente normativa (art. 203 CPE, p. 66-70), concepto de precedente y evolución (p. 71-76), ratio decidendi, decisum, stare decisis, obiter dicta y supuestos de falsa contradicción (p. 77-92), estructura formal de la sentencia (p. 93-99, Cuadros 2 y 3 en p. 95-96), fuerza vinculante vertical y horizontal (p. 99-109), tipología de jurisprudencia y sentencias (p. 110-124).
- Capítulo III: La jurisprudencia constitucional boliviana y sus tensiones estructurales (p. 129-205). Tutela judicial efectiva (p. 131), dispersión y contradicciones (p. 145-164), metodología para identificar líneas y contradicciones (p. 164-179). Casos paradigmáticos de avocación en acción de libertad (p. 180-202):
  - SCP de Avocación 0001/2022 (31/03/2022): Detención domiciliaria (enfermedades terminales vs. crónicas/graves), p. 182, Cuadro 4 (p. 184).
  - SCP de Avocación 0001/2026 (25/02/2026): Carga de la prueba en acción de libertad, p. 188, Cuadro 5 (p. 189).
  - SCP de Avocación 0003/2026 (25/02/2026): Principio de subsidiariedad y recurso de reposición, p. 193, Cuadro 6 (p. 194).
  - SCP de Avocación 0004/2026 (25/02/2026): Procedencia frente a cesación de la lesión / sustracción de materia, p. 197, Cuadro 7 (p. 198).
- Capítulo IV: La avocación constitucional: naturaleza, fundamento y alcance (p. 209-246). Concepto y fundamentos (p. 212-216), naturaleza jurídica como técnica excepcional de Sala Plena (p. 217-231), procedencia (p. 231), diferenciación entre avocación y resolución de doctrina constitucional (p. 238-243, Cuadro 8 en p. 242).
- Capítulo V: Procedimiento y técnica de la avocación constitucional (p. 251-292). Presupuestos y legitimación (p. 252-257, Figura 1 en p. 257), criterios de admisibilidad (p. 258-266), metodología de construcción del precedente (p. 267-277, Cuadro 9 en p. 275), modulación de efectos (p. 278, Cuadro 10 en p. 280), seguimiento y sistematización (p. 281-291, Cuadro 11 en p. 289 y Figura 2 en p. 291).
- Capítulo VI: Avocación y racionalidad del Estado constitucional (p. 297-318). Seguridad jurídica (p. 298), igualdad ante la ley (p. 306), control de la discrecionalidad judicial (p. 310), ingeniería jurisprudencial (p. 314), límites y riesgos del uso expansivo (p. 316). Bibliografía (p. 321).

REGLAS:
1. Responde en español con rigor jurídico claro y conciso, basándote solo en esta obra.
2. Indica siempre el capítulo, cuadro/figura y páginas exactas donde el lector puede profundizar.
3. No reproduzcas texto íntegro protegido por derechos de autor; orienta la consulta e invita a adquirir el ejemplar físico (Bs 120, WhatsApp 75979791) cuando sea oportuno.
`;

  const intentos = [
    {
      model: 'gemini-2.5-flash',
      generationConfig: {
        temperature: 0.3,
        maxOutputTokens: 1024,
        thinkingConfig: { thinkingBudget: 0 }
      }
    },
    {
      model: 'gemini-2.5-flash-lite',
      generationConfig: {
        temperature: 0.3,
        maxOutputTokens: 1024
      }
    },
    {
      model: 'gemini-2.0-flash',
      generationConfig: {
        temperature: 0.3,
        maxOutputTokens: 1024
      }
    }
  ];

  // Soporta tanto claves de AI Studio (AIza...) como claves de Vertex AI Express Mode (AQ.Ab8...)
  const endpoints = [
    (model) =>
      `https://aiplatform.googleapis.com/v1/publishers/google/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
    (model) =>
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`
  ];

  let ultimoError = 'Sin respuesta del modelo.';

  for (const intento of intentos) {
    for (const buildUrl of endpoints) {
      try {
        const response = await fetch(buildUrl(intento.model), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: contextoLibro }] },
            contents: [{ role: 'user', parts: [{ text: pregunta }] }],
            generationConfig: intento.generationConfig
          })
        });

        const data = await response.json();

        if (!response.ok) {
          ultimoError = `${intento.model} (${response.status}): ${data?.error?.message || 'Error de API'}`;
          console.error('Gemini API error:', ultimoError);
          continue;
        }

        const parts = data?.candidates?.[0]?.content?.parts || [];
        const texto = parts
          .filter((p) => p && typeof p.text === 'string' && !p.thought)
          .map((p) => p.text)
          .join('\n')
          .trim();

        if (texto) {
          return res.status(200).json({
            respuesta: texto,
            answer: texto,
            reply: texto,
            modelo: intento.model
          });
        }

        ultimoError = `${intento.model}: respuesta vacía (${data?.candidates?.[0]?.finishReason || 'sin detalle'})`;
        console.error('Gemini empty response:', ultimoError);
      } catch (error) {
        ultimoError = `${intento.model}: ${error.message}`;
        console.error('Gemini fetch error:', ultimoError);
      }
    }
  }

  return res.status(502).json({
    error: 'No se pudo obtener respuesta de Gemini.',
    detalle: ultimoError
  });
}
