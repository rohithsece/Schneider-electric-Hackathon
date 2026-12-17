import {spawn} from 'node:child_process';
const mode=process.argv.includes('--build')?'build':'dev';const child=spawn(process.execPath,['node_modules/next/dist/bin/next',mode,'--webpack',...(mode==='dev'?['--port','5173']:[])],{stdio:'inherit',env:{...process.env,NEXT_PUBLIC_GRID_LAB_ENABLED:'true'}});child.on('exit',code=>process.exit(code??1));
