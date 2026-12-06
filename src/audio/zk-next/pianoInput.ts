export const PIANO_KEYS=["a","w","s","e","d","f","t","g","y","h","u","j"] as const;
export const NOTE_NAMES=["C","C♯","D","D♯","E","F","F♯","G","G♯","A","A♯","B"];
export function pianoName(note:number):string{return NOTE_NAMES[note%12]+(Math.floor(note/12)-1);}
export function keyboardNote(key:string,octave:number):number|null{
 const i=PIANO_KEYS.indexOf(key.toLowerCase() as typeof PIANO_KEYS[number]);
 return i<0||!Number.isInteger(octave)||octave<3||octave>5?null:(octave+1)*12+i;
}
export function midiNoteOn(data:ArrayLike<number>):{note:number;velocity:number}|null{
 if(data.length<3)return null;
 const [status,n,v]=[data[0],data[1],data[2]];
 if(!Number.isInteger(status)||status<0x90||status>0x9f||!Number.isInteger(n)||n<0||n>127||!Number.isInteger(v)||v<1||v>127)return null;
 return {note:n,velocity:v/127};
}
export function addStepNote(steps:number[][],step:number,note:number):number[][]{
 if(steps.length!==16||!Number.isInteger(step)||step<0||step>15||!Number.isInteger(note)||note<48||note>83)throw new Error("Nota o paso fuera del piano roll.");
 const row=steps[step];if(row.includes(note)||row.length>=4)return steps;
 return steps.map((r,i)=>i===step?[...r,note].sort((a,b)=>a-b):r);
}

/** One bar of 4/4, rounded to nearest sixteenth; no wrap at the end. */
export function liveStep(elapsedMs:number,bpm:number):number|null{
 if(!Number.isFinite(elapsedMs)||elapsedMs<0||!Number.isFinite(bpm)||bpm<60||bpm>200)return null;
 const step=60000/bpm/4;if(elapsedMs>=16*step)return null;
 return Math.min(15,Math.round(elapsedMs/step));
}
export function insertExpressive(melody:import("./sequencer").Melody,step:number,note:number,velocity:number):import("./sequencer").Melody{
 if(!Number.isFinite(velocity)||velocity<=0||velocity>1)throw new Error("Velocidad inválida.");
 const steps=addStepNote(melody.steps,step,note);if(!steps[step].includes(note))return melody;
 return {...melody,steps,velocities:{...melody.velocities,[step+":"+note]:Math.max(1,Math.round(velocity*127))}};
}
export function pruneVelocities(steps:number[][],velocities:Record<string,number>|undefined):Record<string,number>|undefined{
 if(!velocities)return undefined;return Object.fromEntries(Object.entries(velocities).filter(([k])=>{const [s,n]=k.split(":").map(Number);return steps[s]?.includes(n);}));
}

export function midiNoteOff(data:ArrayLike<number>):number|null{
 if(data.length<3)return null;const [status,n,v]=[data[0],data[1],data[2]];
 return Number.isInteger(status)&&((status>=0x80&&status<=0x8f)||(status>=0x90&&status<=0x9f&&v===0))&&Number.isInteger(n)&&n>=0&&n<=127?n:null;
}
export function heldSteps(ms:number,bpm:number):number{
 if(!Number.isFinite(ms)||ms<0||!Number.isFinite(bpm)||bpm<60||bpm>200)throw Error("Duración inválida.");
 return Math.max(.25,Math.min(16,Math.round(ms/(60000/bpm/4)*20)/20));
}
export function setNoteDuration(m:import("./sequencer").Melody,step:number,note:number,duration:number):import("./sequencer").Melody{
 if(!Number.isFinite(duration)||duration<.25||duration>16)throw Error("Duración inválida.");
 if(!m.steps[step]?.includes(note))return m;
 return {...m,durations:{...m.durations,[step+":"+note]:duration}};
}
