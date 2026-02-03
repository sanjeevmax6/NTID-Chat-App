const util = require("util");
const Multer = require("multer");
const { format } = require("util");
const {Storage} = require('@google-cloud/storage');
const storage = new Storage({projectId: 'speechtotext-361616', keyFilename: 'google-cloud-key.json'});
const bucket = storage.bucket("ntid_recordings");
const readyUploads = {};

let processFile = Multer({
  storage: Multer.memoryStorage()
}).single("file");

let processFileMiddleware = util.promisify(processFile);

const checkForFile = async(senderID) =>{
  return readyUploads[senderID];
}

const clearFile = async(senderID) => {
  readyUploads[senderID] = undefined;
}

function parseDiarizationData(response){
  const wordList = response.results[response.results.length - 1].alternatives[0].words;
  let i = 0;
  let current_word_idx = 0;
  while(i < response.results.length - 1){
    for(word in response.results[i].alternatives[0].words){
      response.results[i].alternatives[0].words[word].speakerTag = wordList[current_word_idx].speakerTag;
      current_word_idx++;
    }
    i++;
  }
}

async function sendLongAudio(gcsUri, client) {
  // The audio file's encoding, sample rate in hertz, and BCP-47 language code
  const audio = {
    uri: gcsUri,
  };
  const config = {
    encoding: 'MP3',
    sampleRateHertz: 16000,
    languageCode: 'en-US',
    profanityFilter: false,
    enableWordTimeOffsets: true,
    diarizationConfig: {
      enableSpeakerDiarization: true,
      minSpeakerCount: 2,
      maxSpeakerCount: 6,
    },    
    model: "phone_call",

  };
  const request = {
    audio: audio,
    config: config,
  };

  const [operation] = await client.longRunningRecognize(request);
  // Get a Promise representation of the final result of the job
  const [response] = await operation.promise();
  const transcription = response.results
    .map(result => result.alternatives[0].transcript)
    .join('\n');
  //console.log(`Transcription: ${transcription}`);
// Note: The transcript within each result is separate and sequential per result.
// However, the words list within an alternative includes all the words
// from all the results thus far. Thus, to get all the words with speaker
// tags, you only have to take the words list from the last result:
  parseDiarizationData(response);
  return response
}
  
const uploadFile = async (req, res, client) => {
  try {
    await processFileMiddleware(req, res);

    if (!req.file) {
      return res.status(400).send({ message: "Please upload a file!" });
    }

    // Create a new blob in the bucket and upload the file data.
    const blob = bucket.file(req.file.originalname);
    const blobStream = blob.createWriteStream({
      resumable: false,
    });

    blobStream.on("error", (err) => {
      res.status(500).send({ message: err.message });
    });

    blobStream.on("finish", async (data) => {
      // Create URL for directly file access via HTTP.
      const publicUrl = format(
        `gs://${bucket.name}/${blob.name}`
      );
      const uploadResult = await sendLongAudio(publicUrl, client);
      console.log(uploadResult)
      console.log(publicUrl)
      /**
       * res.status(200).send({
        message: "Uploaded the file successfully: " + req.file.originalname,
        url: publicUrl,
        messages: uploadResult
      });
      */
     readyUploads[req.body.senderID] = {
      message: "Uploaded the file successfully: " + req.file.originalname,
      url: publicUrl,
      messages: uploadResult
    }
    });

    blobStream.end(req.file.buffer);
  } catch (err) {
    res.status(500).send({
      message: `Could not upload the file: ${req.file.originalname}. ${err}`,
    });
  }
};
module.exports = {uploadFile: uploadFile, checkForFile: checkForFile, clearFile: clearFile};