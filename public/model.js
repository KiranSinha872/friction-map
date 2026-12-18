import { themes, embeddingLabels } from './engine.js';

let loading;
let prototypes;
const cache = new Map();
const library = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1';

self.onmessage = async ({data:notes}) => {
  try {
    const encoder = await (loading ??= load());
    const texts = [...new Set(notes.map(note => note.text))].filter(text => !cache.has(text));
    while (cache.size + texts.length > 240) cache.delete(cache.keys().next().value);
    for (let start=0; start<texts.length; start+=8) {
      const batch = texts.slice(start,start+8);
      const vectors = await encode(encoder,batch);
      batch.forEach((text,index) => cache.set(text,vectors[index]));
    }
    self.postMessage({labels:embeddingLabels(notes,[...prototypes,...notes.map(note => cache.get(note.text))])});
  } catch {
    loading = undefined;
    self.postMessage({error:'The AI model could not load. Check your connection and retry, or use Quick scan.'});
  }
};

async function load() {
  const {pipeline,env} = await import(library);
  env.allowLocalModels = false;
  env.backends.onnx.wasm.numThreads = 1;
  const encoder = await pipeline('feature-extraction','Xenova/all-MiniLM-L6-v2',{dtype:'q8',device:'wasm'});
  prototypes = await encode(encoder,themes.slice(0,-1).map(theme => theme.prompt));
  return encoder;
}

async function encode(encoder,texts) {
  const tensor = await encoder(texts,{pooling:'mean',normalize:true});
  return tensor.tolist();
}
