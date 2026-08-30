// This is a simple example of how to use the Highrise SDK to create a bot.
const { Highrise, Events, Emotes,Facing,Movements, Users} = require("highrise.sdk.dev");
const token= "98e5a761829ef63a8bf343f91e4ed6d8242d59d1e993a36b7c7f04bc1da15487";
const bot_id= "6a91b8bc860a8b985576e592";
const room= "6a920901203bcba68944c6f1";



const bot = new Highrise({
  Events: [
    Events.Messages,
    Events.Joins,
    Events.Leaves,
    Events.DirectMessages,
    Events.Emotes,
    Events.Movements
  ],
  AutoFetchMessages: true, // Fetches messages on direct message events.
  Cache: true // Caches players in the room.
});

//Mensagems/Ações de Públicas e Privadas da Sala!

// Listen for the ready event.
bot.on('ready', (session) => {
  console.log(`Bot está online em ${session.room_info.room_name}.`.cyan);
  
});

//Chat
bot.on("chatCreate", (user, message) => {

  console.log(`[CHAT]: ${user.username}: ${message}`);

  if(bot.id===user.id)return;
 
  //Menssagem Pública
  if(message.includes("!kairo")){
    bot.message.send("Menssagem de teste pública");
  }
  
  //Menssagem Privada(Sussurro)
  if(message.includes("#kairo")){
    bot.whisper.send(user.id,"Menssagem de teste privada");
  }

  //Emotes!

  const emotes = Object.keys(Emotes);


  const index = Number(message) - 1;

  if (emotes[index]) {
    return bot.player.emote(user.id, Emotes[emotes[index]].id);
  }
});

bot.on("playerEmote",(user,sender,emote)=>{ 
  bot.whisper.send(user.id,sender.username+" usou "+emote);
});

// Menssagem Privada(DM)

bot.on("messageCreate", (user_id, data, message) => {
  console.log(`[DIRECT MESSAGE]: ${user_id}:${data.id} - ${message}`);
  if(bot.id===user_id)return;

  if(message === "hi"){
    bot.direct.send(data.id, "Menssagem de teste privada(DM)");
  }else if(message === "inventory"){
    bot.inventory.get().then((inventory) => {
      bot.direct.send(data.id, inventory.map(item => `${item.name} (ID: ${item.id})`).join("\n"));
    }).catch(e => console.error(e));
  }
});





















bot.on('error', (message) => {
  console.log("!"+message.red+"!");
});


// Login to the room.
bot.login(token, room);