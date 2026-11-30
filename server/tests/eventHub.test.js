import test from 'node:test';
import assert from 'node:assert/strict';
import { teamLeagueStandings,leagueYearStart } from '../services/teamLeagueStandings.js';
import { youtubeId } from '../services/assetAttachment.js';
const team=(id,name)=>({_id:id,name,toJSON:()=>({logo:''})});
function meeting(sides,matches){
 const ids=sides.map((team,i)=>({player:'p'+i,team}));
 return {type:'inter_team',status:'completed',phase:'completed',
   interTeamSides:sides.map(team=>({team})),playerParticipants:ids,
   rounds:[{matches:matches.map(([score1,score2])=>({
    player1:'p0',player2:'p1',result:{winner:score1>score2?'player1':score1<score2?'player2':'draw',score1,score2,drawnGames:0}
   }))}]};
}
test('official league standings sum individual match points and W/D/L across meetings', () => {
 const teams = [team('a', 'א'), team('b', 'ב'), team('c', 'ג')];
 const rows = teamLeagueStandings(teams, [
  meeting(['a', 'b'], [[2, 0], [2, 1]]),
  meeting(['a', 'c'], [[0, 2], [1, 1]]),
 ]);
 assert.deepEqual(rows.map(({id, leaguePoints, played, wins, draws, losses, position}) => ({
  id, leaguePoints, played, wins, draws, losses, position,
 })), [
  {id: 'a', leaguePoints: 7, played: 4, wins: 2, draws: 1, losses: 1, position: 1},
  {id: 'c', leaguePoints: 4, played: 2, wins: 1, draws: 1, losses: 0, position: 2},
  {id: 'b', leaguePoints: 0, played: 2, wins: 0, draws: 0, losses: 2, position: 3},
 ]);
});
test('equal match points share a position even when game differential differs', () => {
 const rows = teamLeagueStandings([team('a', 'א'), team('b', 'ב')], [
  meeting(['a', 'b'], [[2, 0], [1, 2]]),
 ]);
 assert.deepEqual(rows.map(({leaguePoints, position}) => ({leaguePoints, position})), [
  {leaguePoints: 3, position: 1},
  {leaguePoints: 3, position: 1},
 ]);
});
test('unfinished/non-official tournaments never score',()=>{
 const rows=teamLeagueStandings([team('a','א'),team('b','ב')],[
  {...meeting(['a','b'],[[2,0]]),phase:'running'},
  {...meeting(['a','b'],[[2,0]]),type:'team_internal'},
 ]);
 assert.ok(rows.every(r=>r.played===0&&r.leaguePoints===0));
});
test('competition year begins in September Israel time',()=>{
 assert.equal(leagueYearStart(new Date('2026-10-15T10:00:00Z')).toISOString(),'2026-08-31T21:00:00.000Z');
 assert.equal(leagueYearStart(new Date('2026-02-15T10:00:00Z')).toISOString(),'2025-08-31T21:00:00.000Z');
});
test('YouTube accepts bounded HTTPS video IDs only',()=>{
 assert.equal(youtubeId('https://youtu.be/AbCdEf123_-'),'AbCdEf123_-');
 assert.equal(youtubeId('https://www.youtube.com/watch?v=AbCdEf123_-'),'AbCdEf123_-');
 for (const input of ['http://youtu.be/AbCdEf123_-','https://evil-youtube.com/watch?v=AbCdEf123_-','https://www.youtube.com/watch?v=<script>','javascript:alert(1)','https://youtu.be/invalid']) {
  assert.throws(()=>youtubeId(input));
 }
});
