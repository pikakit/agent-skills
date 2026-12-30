import { createRequire as __pikakitCreateRequire } from 'node:module'; const require = __pikakitCreateRequire(import.meta.url);
var KnowledgeRetrievalError=class extends Error{constructor(code,message){super(message);this.code=code;this.name="KnowledgeRetrievalError"}code};export{KnowledgeRetrievalError};
