import { GoogleGenAI } from '@google/genai';
import { TOOL_DECLARATIONS } from './agent/core/toolDefinitions';
const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! });
for (const model of ['gemini-2.5-flash', process.env.GEMINI_MODEL!]) {
  try {
    const r = await ai.models.generateContent({ model, contents: [{ role: 'user', parts: [{ text: 'What medicines do I take?' }] }],
      config: { systemInstruction: 'You are a helper.', temperature: 0.2, maxOutputTokens: 1024,
        tools: [{ functionDeclarations: TOOL_DECLARATIONS.map(t => ({ name: t.name, description: t.description, parametersJsonSchema: t.parametersJsonSchema })) }],
        automaticFunctionCalling: { disable: true } } });
    console.log(model, 'OK', JSON.stringify(r.candidates?.[0]?.content?.parts?.map(p => p.functionCall?.name ?? 'text')));
  } catch (e: any) { console.log(model, 'ERR', e.status, String(e.message).slice(0, 400)); }
}
