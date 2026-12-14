import agents from './lib/agents.mjs'

for(const {agent,state,project,title,plan,toolCalls,turns} of (await agents()).sessions){
  console.log([agent,state,project,Array.from(title).slice(0,20).join(''),plan.length,toolCalls,turns].join('\t'))
}
