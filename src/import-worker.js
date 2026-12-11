import {readWorkbook} from './platform-import.js';
self.onmessage=async e=>{try{self.postMessage({result:await readWorkbook(e.data.buffer,e.data.filename)});}catch(error){self.postMessage({error:error.message||'工作簿读取失败，请检查文件格式。'});}};
