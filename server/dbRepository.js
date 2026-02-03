// const firebase = require('firebase/app');
// const firebaseActions = require('firebase/firestore/lite');

const { initializeApp, applicationDefault, cert } = require('firebase-admin/app');
const { getFirestore, Timestamp, FieldValue } = require('firebase-admin/firestore');

class DbRepository {
  constructor() {
    /* Firebase setup */
    this.firebaseConfig = {
      apiKey: "AIzaSyCDhCvbC-wlRaYdJhgpFjk5QJydW98mf4Y",
      authDomain: "speechtotextdb-4e491.firebaseapp.com",
      databaseURL: "https://speechtotextdb-4e491-default-rtdb.firebaseio.com",
      projectId: "speechtotextdb-4e491",
      storageBucket: "speechtotextdb-4e491.appspot.com",
      messagingSenderId: "44531135133",
      appId: "1:44531135133:web:cbbd90a794c98eff2a1a74"
    };

    const serviceAccount = require("./speechtotextdb-4e491-firebase-adminsdk-o6x42-579c07b450.json");

    initializeApp({
      credential: cert(serviceAccount)
    });    
    this.db = getFirestore();
    this.transcriptsCollectionName = "transcript-logs";
  }

  getLog = async function(roomId) {
    const logRef = await this.db.collection(this.transcriptsCollectionName).doc(roomId);
    const doc = await logRef.get();
    return doc.data();
  }

  getLogs = async function () {
    const collection = this.db.collection(this.transcriptsCollectionName);
    const snapshot = await collection.get();
    return snapshot.docs.map(doc => { return { "id": doc.data()["id"], "timestamp": doc.data()["timestamp"].toDate() }; });
  }

  addNewLog = async function (roomId, userIds) {
    // TODO: check with existing and union here if possible

    const data = { "id": roomId, "timestamp": new Date(), "users": userIds, "messages": [] };
    const targetDoc = await this.db.collection(this.transcriptsCollectionName).doc(roomId);
    if(!(await targetDoc.get()).exists){
      await this.db.collection(this.transcriptsCollectionName).doc(roomId).set(data);
    }
  }

  addMessage = async function (roomId, message, speakerType) {
    const logRef = await this.db.collection(this.transcriptsCollectionName).doc(roomId);
    let message_json = JSON.parse(message)
    message_json['message_timestamp'] = (new Date()).toISOString()
    message_json['speaker_type'] = speakerType
    await logRef.update({
      "messages": FieldValue.arrayUnion(JSON.stringify(message_json))
    });
  }

  addTextMessageToLog = async function(content, roomId, userId, speakerType){
    const logRef = await this.db.collection(this.transcriptsCollectionName).doc(roomId);
    const startTimeInMS = await logRef.get().then(async function(doc) {
      return (doc.data().timestamp._seconds * 1000) + (doc.data().timestamp._nanoseconds / 1000000);
    })
    const endTimeString = (new Date()).toISOString()
    let formattedData = {
      results: [
      { alternatives: [{"words": [], transcript: content.content, confidence: -1}],
        isFinal: true,
        stability: 0,
        resultEndTime: endTimeString,
        channelTag: 0,
        languageCode: 'en-us'
      }
      ],
      error: null,
      speechEventType: 'SPEECH_EVENT_UNSPECIFIED',
      totalBilledTime: { seconds: 0, nanos: 0},
      speakerIndex: -1,
      userId: userId,
      type: "Text",
      id: content.messageId
    }
    formattedData.results[0].alternatives[0].words = content.message.split(" ").map((word) => ({
      startTime: {
        seconds: Math.floor((content.startTime - startTimeInMS) / 1000),
        nanos: ((content.startTime - startTimeInMS) % 1000) * 1000000
      },
      endTime: {
        seconds: Math.floor((content.endTime - startTimeInMS) / 1000),
        nanos: ((content.endTime - startTimeInMS) % 1000) * 1000000
      },
      word: word,
      speakerTag: -1
    })
      
    );
    console.log(JSON.stringify(formattedData));
    this.addMessage(roomId, JSON.stringify(formattedData), speakerType)
  }

  addASREditedMessageToLog = async function(roomId, messageId, content, editTime){
    const logRef = await this.db.collection(this.transcriptsCollectionName).doc(roomId);
    logRef.get().then(async function(doc) {
      let messagesArray = doc.data().messages
      for(let idx in messagesArray){
        let message = JSON.parse(messagesArray[idx])
        if(message.id == messageId && content != message.results[0].alternatives[0].transcript){
          message['typedMessage'] = content
          message['editTime'] = editTime
          messagesArray[idx] = JSON.stringify(message)
        }
      }
      await logRef.update({
        "messages": messagesArray,
      })
    })
    
  }
}

module.exports = { DbRepository }