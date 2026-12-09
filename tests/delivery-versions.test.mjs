import {test} from "node:test";
import assert from "node:assert/strict";
import {planDeliveryVersion} from "../src/audio/zk-next/deliveryVersions.ts";
import {audibleTracks,groupGainDb} from "../src/audio/zk-next/groupMixer.ts";
const tracks=[
 {id:"lead",group:"vocals",gainDb:-2,offset:0,duration:4,mute:false,solo:false},
 {id:"chorus",group:"backing",gainDb:-8,offset:1,duration:3,mute:false,solo:false},
 {id:"drums",group:"drums",gainDb:-3,offset:0,duration:6,mute:false,solo:true},
 {id:"bass",group:"bass",gainDb:-4,offset:0,duration:6,mute:true,solo:false},
 {id:"keys",group:"instruments",gainDb:-5,offset:0,duration:6,mute:false,solo:false},
 {id:"unknown",gainDb:0,offset:10,duration:1,mute:false,solo:false}
];
test("instrumental and acapella keep timeline while routing only assigned audible tracks",()=>{
 const groups={instruments:{gainDb:-3,mute:false}},before=JSON.stringify(tracks),a=planDeliveryVersion(tracks,groups,"acapella"),b=planDeliveryVersion(tracks,groups,"instrumental");
 assert.deepEqual(audibleTracks(a.tracks,groups).map(t=>t.id),["lead","chorus"]);
 assert.deepEqual(audibleTracks(b.tracks,groups).map(t=>t.id),["drums","keys"]);
 assert.equal(a.included,2);assert.equal(b.unassigned,1);
 assert.equal(groupGainDb(b.tracks[4],groups),-3);
 assert.equal(Math.max(...a.tracks.map(t=>t.offset+t.duration)),11);
 assert.equal(a.tracks.length,tracks.length);assert.equal(JSON.stringify(tracks),before);
});
test("group mutes remain effective, solo does not leak and unsupported versions fail",()=>{
 const groups={vocals:{gainDb:0,mute:true},backing:{gainDb:0,mute:true}};
 const a=planDeliveryVersion(tracks,groups,"acapella");
 assert.equal(a.included,0);assert.deepEqual(audibleTracks(a.tracks,groups),[]);
 assert.ok(a.tracks.every(t=>!t.solo));assert.throws(()=>planDeliveryVersion(tracks,{},"other"));
});
