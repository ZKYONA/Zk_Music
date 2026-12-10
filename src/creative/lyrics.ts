import {wordProsody} from "./lyricProsody.ts";
export const LYRIC_STYLES=["Trap","Reggaetón","Rap","Drill","Lo-fi","Pop","R&B","Afrobeat","Dancehall","House","Reggaetón clásico","Dembow","Trap latino","Fusión urbana con guitarra"] as const;
export const LYRIC_MOODS=["Superación","Romántico","Melancólico","Fiesta","Reflexivo"] as const;
export type LyricStyle=typeof LYRIC_STYLES[number];export type LyricMood=typeof LYRIC_MOODS[number];
const phrases:Record<LyricMood,string[][]>={
 "Superación":[["Me caí, volví a empezar","Cada paso me enseñó a confiar","Aunque cueste voy a caminar","Lo que sueño lo voy a trabajar"],["No me borra la tormenta","Mi futuro no está en venta","Cada herida me alimenta","Hoy mi voz cruza la puerta"]],
 "Romántico":[["Tu mirada cambia mi ciudad","En silencio encuentro claridad","Si me pierdo, vuelve tu verdad","A tu lado el tiempo pierde edad"],["Entre luces de madrugada","Tu sonrisa me tiene en calma","Lo que siento no pide nada","Solo un ritmo que abrace el alma"]],
 "Melancólico":[["Las luces se apagan al pasar","Lo que fuimos vuelve a despertar","Cada calle me vuelve a recordar","Y la noche no me deja descansar"],["Guardé las palabras que dolían","Los recuerdos nunca se dormían","En mi cuarto las horas corrían","Y mis ganas de hablar se perdían"]],
 "Fiesta":[["El ritmo nos invita a bailar","Hoy la noche se vuelve un lugar","Deja el miedo, vamos a cantar","Que los bajos nos hagan vibrar"],["Suenan luces en la avenida","Cada vuelta nos llena de vida","No hay reloj que marque la salida","Esta noche se queda encendida"]],
 "Reflexivo":[["Miro el mundo desde otro lugar","Hay preguntas que me hacen cambiar","No todo se puede explicar","Pero el ritmo me ayuda a pensar"],["Entre dudas busco una salida","Cada historia tiene su medida","Mi silencio también tiene vida","Y la letra le da voz a la herida"]]
};
// Independent development verses, rather than reversing verse one.
const developments:Record<LyricMood,string[][]>={
 "Superación":[["Con las manos llenas de polvo","Voy dejando atrás lo que estorba","No le debo mis pasos al miedo","Hoy construyo lo que era un deseo"],["En la mesa dibujé mi plan","Cada deuda me enseñó a avanzar","Si la puerta no se quiere abrir","Con paciencia aprendo a construir"],["Ya no cuento las veces que caí","Miro todo lo que conseguí","Con los míos aprendí a crecer","Y mañana vuelvo a amanecer"]],
 "Romántico":[["Dejé el café servido para dos","En la ventana se escuchaba tu voz","No hace falta prometer el mar","Si tenemos un lugar para quedar"],["Tu mensaje iluminó el andén","Me quedé esperando el último tren","Entre calles que no saben de los dos","Encontré refugio al oír tu voz"],["Caminamos sin mirar el reloj","Cada esquina guarda algo de los dos","Si mañana cambia la estación","Que nos quede intacta la canción"]],
 "Melancólico":[["Tu taza sigue junto al ventanal","El invierno se volvió habitual","No borré la fecha del papel","Pero aprendí a despedirme de él"],["Doblé la carta dentro del cajón","Se hizo polvo aquella explicación","Ya no busco huellas en el andén","Poco a poco vuelvo a estar bien"],["La ciudad siguió sin preguntar","Y los días me enseñaron a soltar","Aunque duela caminar sin ti","Hay un mundo que me espera a mí"]],
 "Fiesta":[["Se abre paso el bajo en el salón","Cada vuelta cambia la expresión","De la esquina al centro de la pista","Que la noche nunca pierda vista"],["Un destello cruza el callejón","Y la gente sigue la canción","Si nos llaman desde otro lugar","Que nos encuentren al bailar"],["La mañana empieza a aparecer","Pero nadie se quiere perder","Ese ritmo que nos hace sonreír","Otra vuelta antes de salir"]],
 "Reflexivo":[["Un cuaderno abierto sobre el tren","Me recuerda lo que hice bien","Hay respuestas que no quiero dar","Hasta que las pueda comprobar"],["Me pregunto qué dejé pasar","Cuántas veces elegí callar","No pretendo saber el final","Solo entender lo fundamental"],["En el vidrio miro mi reflejo","Voy soltando lo que queda lejos","Cada duda tiene su razón","Y cada pausa cambia la canción"]]
};
const bridgeLines:Record<LyricMood,string[]>={"Superación":["Respiro, vuelvo a intentar","No me voy a detener"],"Romántico":["Baja el ruido de la ciudad","Quédate un momento más"],"Melancólico":["Dejo abierta la ventana","Que entre luz por la mañana"],"Fiesta":["Que se escuche el corazón","Una pausa, otra canción"],"Reflexivo":["No tengo todo resuelto","Pero ya no voy tan lejos"]};
/** A local template sketch, not open-ended AI. Theme is retained verbatim;
 * independent verses develop the selected emotion without duplicating lines. */
export function draftLyrics(topic:string,style:LyricStyle,mood:LyricMood,seed:number):string{
 const theme=topic.trim().replace(/\s+/g," ").slice(0,180);
 if(!theme||!LYRIC_STYLES.includes(style)||!LYRIC_MOODS.includes(mood)||!Number.isInteger(seed))throw new Error("Escribe una idea y elige un estilo.");
 const n=seed>>>0,bank=phrases[mood],hook=bank[n%bank.length],verse=bank[(n+1)%bank.length],development=developments[mood][Math.floor(n/2)%3];
 const club=["Reggaetón","Reggaetón clásico","Dembow","Dancehall","House","Afrobeat"].includes(style),rap=["Rap","Trap","Trap latino","Drill"].includes(style);
 const chorus=club?[theme,hook[0],theme,hook[1]]:[theme,hook[0],hook[1],theme];
 const sections=[(rap?"[Intro · entrada de voz]":"[Intro · melodía]")+"\n"+theme,"[Verso 1]\n"+verse.join("\n")];
 if(!rap)sections.push("[Pre-coro]\n"+hook.slice(2).join("\n"));
 sections.push("[Coro]\n"+chorus.join("\n"),"[Verso 2]\n"+development.join("\n"));
 if(!rap&&!club)sections.push("[Puente]\n"+bridgeLines[mood].join("\n"));
 sections.push("[Coro final]\n"+chorus.join("\n"));
 return sections.join("\n\n");
}
export function rhymeIdeas(word:string):string[]{
 const text=word.toLowerCase().trim().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-zñ]/g,"");
 const bank=["caminar","bailar","soñar","cantar","volar","brillar","mirar","despertar","respirar","corazón","canción","ilusión","razón","dirección","pasión","emoción","distancia","constancia","elegancia","fragancia","vida","salida","herida","medida","perdida","encendida","verdad","ciudad","libertad","claridad","realidad","amistad","calma","alma","palma","mañana","ventana","campana","cercana","noche","coche","broche","cielo","suelo","vuelo","hielo","desvelo","fuego","juego","luego","miedo","ruido","latido","olvido","sentido","perdido","destino","camino","vino","divino","instante","adelante","constante","distante","suerte","fuerte","muerte","verte","luz","cruz"];
 if(text.length<2)return [];
 const target=wordProsody(word);if(!target)return [];
 const normalized=(s:string)=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"");
 return bank.filter(w=>normalized(w)!==text).map(w=>({w,p:wordProsody(w)}))
 .filter(x=>x.p&&(x.p.consonant===target.consonant||x.p.assonant===target.assonant))
 .sort((a,b)=>Number(b.p!.consonant===target.consonant)-Number(a.p!.consonant===target.consonant))
 .map(x=>x.w).slice(0,12);
}
