import {replay} from './operations';
import {dcEngine} from './dc';
// The worker owns the expensive seek, keeping camera/controls responsive.
self.onmessage=(event:MessageEvent)=>{const {request,config,frames,index,scenario}=event.data;try{const view=replay(config,frames,index,scenario,dcEngine);self.postMessage({request,index,view})}catch(error){self.postMessage({request,error:(error as Error).message})}};
