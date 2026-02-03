require('dotenv').config();
const express = require("express");
const cors = require("cors");
const http = require("http");
const app = express();
const server = http.createServer(app);
const socket = require("socket.io");
const io = socket(server);
const path = require("path");
// const recorder = require('node-record-lpcm16');
var multer  = require('multer')
var upload = multer().array('imgCollection')
const fs = require('fs');
const uuidv4 = require('uuid').v4;
app.use(express.urlencoded({extended: true})); 
app.use(express.json())

// For python dependency
const { execFile } = require('child_process');

//cors
let corsOptions = {
  origin: "http://localhost:8081",
};
app.use(cors(corsOptions));


// google cloud storage setup
const processFile = require("./upload");

/* Google Speech to Text Setup */
// Imports the Google Cloud client library
const speech = require('@google-cloud/speech');
const { SSL_OP_SSLEAY_080_CLIENT_DH_BUG } = require('constants');

const Peer = require('simple-peer');
const { DbRepository } = require('./dbRepository');
//const wrtc = require('wrtc');

// Creates a client
const speechClient = new speech.SpeechClient();

const dbRepository = new DbRepository();

const encoding = 'LINEAR16';
const sampleRateHertz = 16000;
const languageCode = 'en-US'; //en-US

const messageTypeKeys = { asr: 'ASR', text: 'TEXT', edit: 'EDIT' };

const request = {
  config: {
    encoding: encoding,
    sampleRateHertz: sampleRateHertz,
    languageCode: languageCode,
    profanityFilter: false,
    enableWordTimeOffsets: true,
    enableWordConfidence: true,
  },
  interimResults: true, // If you want interim results, set this to true
};
  
/* Socket.io setup */  
const users = {};
const admins = {};
const hiddenUsers = {};
const socketToRoom = {};
const socketToType = {};
const socketToModifier = {};
const socketToPrecision = {};
const socketToRecognitionStream = {};
let counter = 0; // for testing when ASR is disabled
const socketToCtrl = {}; // { snrDb, kp, ki, integ, snrMin, snrMax, targetWER } For Gaussian Noise Injection


app.post('/api/recording', function (req, res) {
  processFile.uploadFile(req, res, speechClient)
  console.log("uploaded file successfully")
})

app.get('/api/recording/ASR', async function(req, res) {
  // Check if a file is stored under the sender's ID, if so, send it and clear it from the system
  fileResponse = await processFile.checkForFile(req.query.senderID);
  res.status(200).send(fileResponse);
  if(fileResponse){
    processFile.clearFile(req.query.senderID);
  }
});

io.on('connection', socket => {
    /**
     * Step 1: A user wants to join a room.
     */
    socket.on("join room", params => {
      // Gathering user parameters
      const roomID = params["roomID"];
      const isAsync = params["isAsync"];
      const isAdmin = params["isAdmin"];
      const speakerType = params["speakerType"];
      const accuracyModifierRAW = params["accuracyModifier"];
      const accuracyPrecisionRAW = params["accuracyPrecision"]
      const targetWERRAW = params["targetWER"]; // To backtrack modifer and precision values

      const toNumOrNull = (v) => {
        if (v === null || v === undefined) return null;
        const n = parseFloat(v);
        return Number.isFinite(n) ? n : null;
      };

      const accuracyModifier = toNumOrNull(accuracyModifierRAW);
      const accuracyPrecision = toNumOrNull(accuracyPrecisionRAW);
      const targetWER = toNumOrNull(targetWERRAW);


      // Check if room is full
        if (users[roomID]) {
            const length = users[roomID].length;
            if (length > 4) {
                socket.emit("notification", { type: "error", message: "Room full, please try later!" });
                return;
            }
            users[roomID].push(socket.id);
        } else {
            users[roomID] = [socket.id];
        }
        if (isAdmin){
          if (admins[roomID]){
            admins[roomID].push(socket.id);
          } else{
            admins[roomID] = [socket.id];
          }
        }
        // Construct socket data mappings
        socketToRoom[socket.id] = roomID;
        socketToType[socket.id] = speakerType;

        // For dynamic precision/accuracy or WER value
        const hasProvidedAccParams = (accuracyModifier !== null) && (accuracyPrecision !== null);

        if (hasProvidedAccParams) {
          socketToModifier[socket.id] = accuracyModifier;
          socketToPrecision[socket.id] = accuracyPrecision;
          
          delete socketToCtrl[socket.id];
          console.log(`Using provided accuracy params for ${socket.id}: modifier=${accuracyModifier}, precision=${accuracyPrecision}`);
        } else if (targetWER !== null) {
          // Grabing SNR values from Python Script
          getGaussianParams(targetWER, (result) => {
            console.log("Here is result from SNR script", result);
            if (!result || typeof result.snr_db !== 'number') {
              console.warn(`SNR seed fetch failed; proceeding without audio modification for ${socket.id}`);
              delete socketToModifier[socket.id];
              delete socketToPrecision[socket.id];
              delete socketToCtrl[socket.id];
              return;
            }
            
            const toNumOrNull = (v) => {
              if (v === null || v === undefined) return null;
              const n = parseFloat(v);
              return Number.isFinite(n) ? n : null;
            };

            const snrDb = toNumOrNull(result.snr_db) ?? 21.0;
            const kp = toNumOrNull(result.kp) ?? 3.0;
            const ki = toNumOrNull(result.ki) ?? 0.2;
            const snrMin = toNumOrNull(result.snr_min_db) ?? 5.0;
            const snrMax = toNumOrNull(result.snr_max_db) ?? 35.0;
            const tgtWer = toNumOrNull(result.target_wer) ?? targetWER;

            socketToCtrl[socket.id] = { snrDb, kp, ki, integ: 0, snrMin, snrMax, targetWER: tgtWer };
            delete socketToModifier[socket.id];
            delete socketToPrecision[socket.id];
            
            console.log(`Initialized SNR controller for ${socket.id}: snrDb=${snrDb}, kp=${kp}, ki=${ki}, bounds=[${snrMin}, ${snrMax}], targetWER=${tgtWer}`);

          });
        } else {
          // No Modification at all
          delete socketToModifier[socket.id];
          delete socketToPrecision[socket.id];
          delete socketToCtrl[socket.id];
          console.log(`No accuracyModifier/accuracyPrecision/targetWER for ${socket.id}; proceeding without audio modification.`);
        }


        const usersInThisRoom = users[roomID].filter(id => id !== socket.id);
        const adminsInThisRoom = admins[roomID] ? admins[roomID].filter(id => id !== socket.id) : [];
        const hiddenUsersInThisRoom =  hiddenUsers[roomID] ? hiddenUsers[roomID] : [];
        // fs.writeFileSync('./transcripts/' + socketToRoom[socket.id] + '.txt', '', { flag: "a+",  encoding: "utf8" });
        
        // If asynchronous, start live feed to the ASR engine
        if (isAsync) {
          startRecognitionStream(socket, true);
        }
        console.log(`User ${socket.id} has joined the room`);

        // Send room data to the new user
        socket.emit("all users", usersInThisRoom, adminsInThisRoom, hiddenUsersInThisRoom);
        
        dbRepository.addNewLog(roomID, users[roomID]);
    });

    /**
     * Notify a user that another user has joined.
     */
    socket.on("sending signal", payload => {
        let roomID = socketToRoom[socket.id]
        let isAdmin = false;
        if (roomID in admins){
          if(admins[roomID].includes(socket.id)){
            isAdmin = true;
          }
        }
        io.to(payload.userToSignal).emit('user joined', { signal: payload.signal, callerID: payload.callerID , isAdmin: isAdmin});
    });

    /**
     * Notifies the user to begin transmitting audio/video.
     */
    socket.on("returning signal", payload => {
        io.to(payload.callerID).emit('receiving returned signal', { signal: payload.signal, id: socket.id });
    });

    /**
     * Removes a user from the room and notifies client.
     */
    socket.on('disconnect', () => {
      console.log(`Disconnecting ${socket.id} from the room`);
      const roomID = socketToRoom[socket.id];
      let room = users[roomID];
      if (room) {
          room = room.filter(id => id !== socket.id);
          users[roomID] = room;
          room.forEach(user => {
            io.to(user).emit('peerDisconnected', {peerId: socket.id})
          })
      }

      stopRecognitionStream(socket);
      delete socketToCtrl[socket.id];
    });

    /**
     * Notify the client that a user has closed their video and should eb shown as hidden
     */
    socket.on('hide user',() =>{
      const roomID = socketToRoom[socket.id];
      let room = users[roomID];
      // For each user in the room that isn't the originating socket, notify them
      room = room.filter(id => id !== socket.id);
      room.forEach(user => {
        io.to(user).emit('user hidden', {peerId: socket.id})
      })
      // Store the hidden user in the list of hidden users for the room
      if (hiddenUsers[roomID]){
        hiddenUsers[roomID].push(socket.id);
      } else{
        hiddenUsers[roomID] = [socket.id];
      }
    })

    /**
     * Notify the client that a user has open their video and should eb shown as hidden
     */
    socket.on('show user',() =>{
      const roomID = socketToRoom[socket.id];
      let room = users[roomID];
      // For each user in the room that isn't the originating socket, notify them
      room = room.filter(id => id !== socket.id);
      room.forEach(user => {
        io.to(user).emit('user shown', {peerId: socket.id})
      })
      // Remove the hidden user from the list of hidden users for the room
      hiddenUsers[roomID] = hiddenUsers[roomID].filter(id => id !== socket.id);
    })

    /**
     * Mechanism to send notifications to a user.
     */
    socket.on('notifyPeer', payload => {
      io.to(payload.peerId).emit("notification", { type: payload.type, message: payload.message })
    })
    
    /**
     * Event handler for when audio is received from the client.
     */
    socket.on('binaryAudioData', function(data) {
      // console.log('Room - received audio');
      // fs.writeFileSync('./transcripts/' + socketToRoom[socket.id] + '.txt', createMessage('Audio', 'Audio received'), { flag: "a+",  encoding: "utf8" });
      receiveData(data, socket);
    })

    /**
     * Add an ASR edited message to the room's log
     */
    socket.on('addASREditedMessageToLog', function(data) {
      let parsedData = JSON.parse(data);
      // Send the parsed data to the database interface
      dbRepository.addASREditedMessageToLog(parsedData['roomId'], parsedData['id'], parsedData['content']);
    })

    /**
     * Add a typed message to the room's log
     */
    socket.on('addTypedMessageToLog', function(data){
      let parsedData = JSON.parse(data);
      // Generate a new message ID and add it to the data
      parsedData.messageId = generateMessageId();
      // Send the parsed data to the database interface
      dbRepository.addTextMessageToLog(parsedData, socketToRoom[socket.id], socket.id, socketToType[socket.id]);
      
    })

    /**
     * Event handler for when a text message is received from the user.
     */
    socket.on('textMessage', function(data) {
      let parsedData = JSON.parse(data);
      // If the message does not have an ID, generate a new one
      if(!parsedData.messageId){
        parsedData.messageId = generateMessageId();
      }
      // If the message does not currently have a start time, it is likely an edited message. Send it to the database interface as such.
      if(!parsedData.startTime){
        dbRepository.addASREditedMessageToLog(socketToRoom[socket.id], parsedData.messageId, parsedData.message);
      }
      // If it does have a start time, treat it as a normal text message and send it to the database interface.
      else{
        dbRepository.addTextMessageToLog(parsedData, socketToRoom[socket.id], socket.id, socketToType[socket.id]);
      }
      // Send the message information to every socket in the room
      users[socketToRoom[socket.id]].forEach(socketId => {
        io.to(socketId).emit('speechData',
        { results: [{ alternatives: [{transcript: parsedData.message}], isFinal: true }],
          speakerIndex: users[socketToRoom[socket.id]].indexOf(socket.id) + 1,
          userId: socket.id,
          type: messageTypeKeys.text,
          id: parsedData.messageId });
      });
    })

    /**
     * Event handler for when a user is typing via keyboard.
     */
    socket.on('typing', () => {
    const roomID = socketToRoom[socket.id];
    if (!roomID) return;

    const speakerIndex = users[socketToRoom[socket.id]].indexOf(socket.id) + 1;

    const typingPayload = {
      userId: socket.id,
      speakerIndex: speakerIndex
    };

    users[roomID].forEach((socketId) => {
      io.to(socketId).emit('userTyping', typingPayload);
    });
  });

  /**
  * Event handler for when a user has stopped typing via keyboard.
  */
  socket.on('stopTyping', () => {
    const roomID = socketToRoom[socket.id];
    if (!roomID) return;

    users[roomID].forEach((socketId) => {
      io.to(socketId).emit('userStoppedTyping', {
        userId: socket.id
      });
    });
  });

    /**
     * Event handler for when a text message is received from the user.
     */
    socket.on('editedASRMessage', function(data) {
      const messageId = generateMessageId();
      users[socketToRoom[socket.id]].forEach(socketId => {
        io.to(socketId).emit('speechData',
        { results: [{ alternatives: [{transcript: data}], isFinal: true }],
          speakerIndex: users[socketToRoom[socket.id]].indexOf(socket.id) + 1,
          userId: socket.id,
          type: messageTypeKeys.text,
          id: messageId });
      });
    })

    /**
     * Event handler for when an edited text message is received from the user.
     */
    socket.on('editMessage', function(data) {
      const message = data.message;
      const parentMessageId = data.parentMessageId;
      const editTime = data.editTime;
      const newMessageId = generateMessageId();
      dbRepository.addASREditedMessageToLog(socketToRoom[socket.id], parentMessageId, data.message.replace(/[\n\r]/g, ""), editTime);
      users[socketToRoom[socket.id]].forEach(socketId => {
        io.to(socketId).emit('speechData',
        { results: [{ alternatives: [{transcript: message}], isFinal: true }],
          speakerIndex: users[socketToRoom[socket.id]].indexOf(socket.id) + 1,
          userId: socket.id,
          type: messageTypeKeys.edit,
          id: parentMessageId,
          parentMessageId: parentMessageId });
      });

      users[socketToRoom[socket.id]].forEach(socketId => {
        if (socketId !== socket.id) {
          io.to(socketId).emit("notification", {
            type: "info",
            message: "Speaker " + (users[socketToRoom[socket.id]].indexOf(socket.id) + 1) + " edited their message."
          });
        }
      });
    })

    /**
     * Event handler for starting synchronous ASR.
     */
    socket.on('syncSpeech', function () {
      if (!socketToRecognitionStream[socket.id]) {
        startRecognitionStream(socket, false);
      }

      io.to(socket.id).emit('syncSpeechStarted');
    })



    socket.on('configSubmit', function(data){
      for(let peerID in data){
        if(data[peerID]["accuracyModifier"] != null){
          socketToModifier[peerID] = parseFloat(data[peerID]["accuracyModifier"])
        }
        if(data[peerID]["accuracyPrecision"] != null){
          socketToPrecision[peerID] = parseFloat(data[peerID]["accuracyPrecision"])
        }

      }
    })

    // Helper function for SNR Noise Injection
    function confTargetForWer(targetWer) {
      if (targetWer <= 0.05) return 0.90; // ~5% WER band
      if (targetWer <= 0.10) return 0.82; // ~10%
      return 0.75;                        // ~15%
    }

    function getUtteranceConfidence(data) {
      const alt = data?.results?.[0]?.alternatives?.[0];
      if (!alt) return null;
      if (typeof alt.confidence === "number") return alt.confidence;

      // fallback: average word confidences if present
      const words = alt.words || [];
      let sum = 0, cnt = 0;
      for (const w of words) {
        if (typeof w.confidence === "number") { sum += w.confidence; cnt++; }
      }
      return cnt > 0 ? (sum / cnt) : null;
    }

    function ema(prev, val, alpha = 0.3) {
      return prev == null ? val : (alpha * val + (1 - alpha) * prev);
    }
    /**
     * Hook to the Google ASR engine. Takes the binary audio data, and transmits the captions depending on the mode.
     * @param {*} client The client for which to create the recognition stream.
     * @param {*} isAsync Determines the mode of transmission.
     */
    function startRecognitionStream(client, isAsync) {
      var recognizeStream = speechClient.streamingRecognize(request)
          .on('error', (err) => {
              console.error('Error when processing audio: ' + (err && err.code ? 'Code: ' + err.code + ' ' : '') + (err && err.details ? err.details : ''));
              console.error('Error dump:');
              console.error(err);
              client.emit('googleCloudStreamError', err);
              // stopRecognitionStream();
              console.log('Attempting to restart stream.')
              startRecognitionStream(client, isAsync);
          })
          // Here it updates
          .on('data', (data) => {
              console.log('Response from Google');
              const responseStr = data.results[0].alternatives.map(alt => alt.transcript).join(" ")
              console.log(request);
              // fs.writeFileSync('./transcripts/' + socketToRoom[client.id] + '.txt', createMessage('Response', responseStr), { flag: "a+",  encoding: "utf8" });

              // send transcript to everyone
              data['speakerIndex'] = users[socketToRoom[client.id]].indexOf(client.id) + 1;
              data['userId'] = client.id;
              data['type'] = messageTypeKeys.asr;

              if (data['results'] && data['results'][0] && data['results'][0].isFinal) {
                data['id'] = generateMessageId();
              }

              if (isAsync) {
                users[socketToRoom[client.id]].forEach(socketId => {
                  io.to(socketId).emit('speechData', data);
                });
              } else {
                io.to(client.id).emit('speechDataSync', data);
              }
              if (data.results[0] && data.results[0].isFinal) {
                console.log(data.results[0].alternatives[0].words)
                dbRepository.addMessage(socketToRoom[client.id], JSON.stringify(data), socketToType[client.id]);

              // --- confidence-based SNR control ---
              const ctrl = socketToCtrl[client.id];
              if (ctrl) {
                const obs = getUtteranceConfidence(data);
                if (obs !== null) {
                  // Smooth confidence to avoid jitter
                  ctrl.obsConfEma = ema(ctrl.obsConfEma, obs, 0.3);
                  const observed = ctrl.obsConfEma ?? obs;
                  const target = confTargetForWer(ctrl.targetWER);
                  // Define error so: low conf (too hard) => positive error => raise SNR (cleaner)
                  const error = target - observed;
                  // Anti-windup clamp for integral term
                  ctrl.integ = Math.max(-5, Math.min(5, (ctrl.integ || 0) + error));
                  const deltaDb = ctrl.kp * error + ctrl.ki * ctrl.integ;
                  ctrl.snrDb = Math.max(ctrl.snrMin, Math.min(ctrl.snrMax, ctrl.snrDb + deltaDb));
                  // console.log(`[${client.id}] conf=${observed.toFixed(3)} target=${target.toFixed(3)} snr=${ctrl.snrDb.toFixed(1)} Δ=${deltaDb.toFixed(2)}`);
                }
                // If confidence isn't available, skip update this utterance.
              }

                if (!isAsync) {
                  stopRecognitionStream(client);
                  delete socketToCtrl[client.id];
                  io.to(client.id).emit('syncSpeechEnded');
                }
              }

              // client.emit('speechData', data);

              // if end of utterance, let's restart stream
              // this is a small hack. After 65 seconds of silence, the stream will still throw an error for speech length limit
              // if (data.results[0] && data.results[0].isFinal) {
              //     stopRecognitionStream();
              //     startRecognitionStream(client, GCSServiceAccount, request);
              //     // console.log('restarted stream serverside');
              // }
          });

          socketToRecognitionStream[client.id] = recognizeStream;
      }

  /**
   * Stops the hook to the Google ASR engine.
   * @param {*} socket The client for which to stop the ASR engine.
   */
  function stopRecognitionStream(socket) {
    if (socketToRecognitionStream[socket.id]) {
      socketToRecognitionStream[socket.id].end();
    }

    socketToRecognitionStream[socket.id] = null;
    delete socketToRecognitionStream[socket.id];
  }

  /**
   * Helper function to hook the Google ASR engine to the speech data.
   * @param {*} data The binary audio data.
   * @param {*} socket The client the data is from.
   */
  function receiveData(data, socket) {
    // if (socketToRecognitionStream[socket.id]) {
    //   // If a modifier is included, apply random noise to the data
    //   if(socketToModifier[socket.id]){
    //     const accuracyPrecision = parseFloat(socketToPrecision[socket.id])
    //     let amplitude = socketToModifier[socket.id] * 128
    //     // Apply the modifier to the audio data
    //     for(let i = 0; i < data.length; i++){
    //       // Applying noise inside to have random noise for each data point
    //       const limitedRandom = (Math.random() * (1 - accuracyPrecision)) + accuracyPrecision
    //       const modifier = limitedRandom * amplitude
    //       const result = data[i] + modifier;
    //       data[i] = Math.max(-32768, Math.min(32767, result));
    //     }
    //   }
    //   // Write the audio data to the Google ASR engine stream
    //   socketToRecognitionStream[socket.id].write(data);
    // } else {
    //   console.warn("Recognition stream is undefined. Stopping the stream for " + socket.id);
    //   stopRecognitionStream(socket);
    // }

    const rec = socketToRecognitionStream[socket.id];
    if (!rec) {
      console.warn("Recognition stream is undefined. Stopping the stream for " + socket.id);
      stopRecognitionStream(socket);
      return;
    }

    let view;
    if (data instanceof Int16Array) {
      view = data; // ideal
    } else if (Buffer.isBuffer(data)) {
      const start = data.byteOffset || 0;
      const total = (data.byteLength ?? data.length) | 0;

      // Ensure we only use an even number of bytes
      const evenTotal = total & ~1;

      if ((start % 2) === 0) {
        // aligned: we can make a view directly
        view = new Int16Array(data.buffer, start, evenTotal / 2);
      } else {
        // misaligned: copy into an aligned Buffer
        const u8 = new Uint8Array(data.buffer, start, evenTotal);
        const copy = Buffer.from(u8); // byteOffset will be 0 (aligned)
        view = new Int16Array(copy.buffer, copy.byteOffset, copy.length / 2);

        // as this is mutated, writing `copy` out later
        data = copy; // so the pass-through at the end uses this aligned buffer
      }
    } else if (data instanceof ArrayBuffer) {
      view = new Int16Array(data);
    } else if (data && data.buffer) {
      view = new Int16Array(data.buffer, data.byteOffset || 0, Math.floor(data.byteLength / 2));
    } else {
      // unknown shape; just passing through
      rec.write(data);
      return;
    }

    // Adding SNR noise if approporiate
    const ctrl = socketToCtrl[socket.id];
    if (ctrl && typeof ctrl.snrDb === "number") {
      addGaussianNoiseForTargetSNR(view, ctrl.snrDb);
    } else if (socketToModifier[socket.id]) {
      const accuracyPrecision = parseFloat(socketToPrecision[socket.id]);
      const amplitude = socketToModifier[socket.id] * 128;
      for (let i = 0; i < view.length; i++) {
        const limitedRandom = (Math.random() * (1 - accuracyPrecision)) + accuracyPrecision;
        const modifier = limitedRandom * amplitude;
        let result = view[i] + modifier;
        if (result > 32767) result = 32767;
        else if (result < -32768) result = -32768;
        view[i] = result;
      }
    }

    const outBuf = Buffer.isBuffer(data)
      ? data // already backed by same memory we mutated
      : Buffer.from(view.buffer, view.byteOffset || 0, view.length * 2);

    rec.write(outBuf);
  }

  // To initialize params for SNR Noise Injection
  function getGaussianParams(targetWER, callback) {
    const path = require('path');
    const scriptPath = path.join(__dirname, 'initialize_snr.py');
    
    execFile('python3', [scriptPath, targetWER], (error, stdout, stderr) => {
      if (error) {
        console.error('Python script error:', error.message);
        return callback(null);
      }

      try {
        const result = JSON.parse(stdout);
        callback(result);
      } catch (err) {
        console.error('Failed to parse Python output:', stdout);
        callback(null);
      }
    });
  }

  // Injects noise with current params
  function addGaussianNoiseForTargetSNR(int16Chunk, snrDb) {
    let sumSquares = 0;
    for (let i = 0; i < int16Chunk.length; i++) sumSquares += int16Chunk[i] * int16Chunk[i];
    const N = Math.max(1, int16Chunk.length);
    const rms = Math.sqrt(sumSquares / N);
    if (rms < 1) return; // skip near-silence
    const noiseRms = rms / Math.pow(10, snrDb / 20);

    function randn() {
      let u = 0, v = 0; while (u === 0) u = Math.random(); while (v === 0) v = Math.random();
      return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
    }
    for (let i = 0; i < int16Chunk.length; i++) {
      let out = int16Chunk[i] + randn() * noiseRms;
      if (out > 32767) out = 32767; else if (out < -32768) out = -32768;
      int16Chunk[i] = out;
    }
  }

  

  function generateMessageId() {
    return uuidv4();
  }

});

/**
 * REST API for getting the list of transcript metadata.
 */
app.get("/api/transcript", function (request, response) {
  dbRepository.getLogs().then(data => {
    response.json(data);
  }).catch(error => {
    console.log(error);
    response.status(500).send(error);
  });
});

/**
 * REST API for downloading all transcripts for an id.
 */
app.get("/api/download", function (request, response) {
  const id = request.query.id;
  const doc = dbRepository.getLog(id).then(data => {
    response.json(data);
  }).catch(error => {
    console.log(error);
    response.status(500).send(error);
  });
});

/**
 * REST API for getting ICE servers from the TWILIO account.
 */
app.get("/api/credentials", function (request, response) {
  // Download the helper library from https://www.twilio.com/docs/node/install
  // Find your Account SID and Auth Token at twilio.com/console
  // and set the environment variables. See http://twil.io/secure
  const accountSid = process.env.TWILIO_ACCOUNT_SID;
  const authToken = process.env.TWILIO_AUTH_TOKEN;

  const client = require('twilio')(accountSid, authToken);

  client.tokens.create().then(token => {
    response.json(token);
    }).catch(error => {
      console.log(error);
      response.status(500).send(error);
    });
});

app.use(express.urlencoded({extended: true}));
app.use(express.json())

app.post('/api/fileToASR', (req, res) => {
  console.log(req.body.file)
})

// For deployment
app.use(express.static(path.resolve(__dirname, '../client/build')));

app.get('*', (req, res) => {
    res.sendFile(path.resolve(__dirname, '../client/build', 'index.html'));
});

const port = process.env.PORT || 8000;
server.listen(port, () => console.log(`Server is up on port ${port}`));
/*
https://cloud.google.com/dotnet/docs/reference/Google.Cloud.Speech.V1/latest/Google.Cloud.Speech.V1.SpeechRecognitionAlternative
{
    "results": [
      {
        "alternatives": [
          {
            "words": [
              {
                "startTime": {
                  "seconds": "14",
                  "nanos": 500000000
                },
                "endTime": {
                  "seconds": "15",
                  "nanos": 100000000
                },
                "word": "test",
                "speakerTag": 0
              }
            ],
            "transcript": " test",
            "confidence": 0.8717851638793945
          }
        ],
        "isFinal": true,
        "stability": 0,
        "resultEndTime": {
          "seconds": "15",
          "nanos": 620000000
        },
        "channelTag": 0,
        "languageCode": ""
      }
    ],
    "error": null,
    "speechEventType": "SPEECH_EVENT_UNSPECIFIED",
    "totalBilledTime": {
      "seconds": "30",
      "nanos": 0
    }
  }
  */

  /*
  Deprecated Functions

  function createMessage(type, message) {
    return getFormattedDate() + '\t' + type + '\t' + message + '\n';
  }
  
  function getFormattedDate() {
    return new Date().toISOString();
  }
*/