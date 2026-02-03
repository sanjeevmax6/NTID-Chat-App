import moment from 'moment';
import { ExportToCsv } from 'export-to-csv';
import AppUtil from '../util/AppUtil';
import AppConstants from '../AppConstants';

class ASRToCSV {
  /**
   * A constructor for the ASRToCSV converter module
   * @param {*} startTime
   * @param {*} timeDataInTranscript
   */
  constructor(startTime, timeDataInTranscript) {
    this.startTime = startTime;
    this.timeDataInTranscript = timeDataInTranscript;
  }
  /**
   * Takes the raw data recieved from uploading a recording MP3 and parses it
   * @param {*} data The raw data
   */
  ParseRecordingData(data) {
    let formattedData = { messages: [] };
    let i = 0;
    while (i < data.messages.results.length - 1) {
      formattedData.messages.push(JSON.stringify({ results: [data.messages.results[i]] }));
      i++;
    }
    this.ASRDataToCSV(formattedData, this.startTime);
  }
  /**
   * Parser for the word data of a specific message
   * @param {*} data The message's data
   * @param {*} startTime The startTime of the recording
   * @param {*} message_timestamp The timestamp of the message
   * @returns
   */
  parseWordData(data, startTime, message_timestamp) {
    const offset =
      Math.floor(message_timestamp.diff(startTime) / 300000) * 300000 +
      parseInt(data.endTime.seconds) * 1000;
    const finalTimeStamp = moment(startTime).add(offset, 'ms');
    return {
      word: data.word,
      timestamp: moment(finalTimeStamp._d).toISOString(),
    };
  }

  levenshtein(original, edited) {
    const m = original.length;
    const n = edited.length;
    const dynamicArray = new Array(m + 1).fill(null).map(() => new Array(n + 1).fill(0));
    for (let i = 0; i <= m; i++) {
      for (let j = 0; j <= n; j++) {
        if (i === 0) {
          dynamicArray[i][j] = j;
        } else if (j === 0) {
          dynamicArray[i][j] = i;
        } else if (original[i - 1] === edited[j - 1]) {
          dynamicArray[i][j] = dynamicArray[i - 1][j - 1];
        } else {
          dynamicArray[i][j] =
            1 +
            Math.min(dynamicArray[i - 1][j], dynamicArray[i][j - 1], dynamicArray[i - 1][j - 1]);
        }
      }
    }
    return dynamicArray[m][n];
  }
  /**
   * Converts the ASR Data to a CSV
   * @param {*} data The ASR Data
   * @param {*} timestamp The timestamp of the ASR data
   * @param {*} type The type of data (recorded/live)
   */
  ASRDataToCSV(data, timestamp, type) {
    let isFirstWord = true;
    //Initialize the list of words from the transcript
    let wordList = [];
    if (data['messages'].length < 1) {
      AppUtil.createNotification(
        'This transcript is empty. If you believe this is a mistake, please contact an administrator',
        AppConstants.notificationType.error
      );
      return;
    }
    const formattedData = data['messages']
      .map((msg) => {
        return JSON.parse(msg);
      })
      .filter(
        (msg) =>
          msg.results &&
          msg.results[0] &&
          msg.results[0]['alternatives'] &&
          msg.results[0]['alternatives'].length > 0 &&
          msg.results[0]['alternatives'][0].words &&
          msg.results[0]['alternatives'][0].words.length > 0
      )
      .map((msg) => {
        // Get the amount of words in a message
        const wordCount = msg.results[0].alternatives[0].words.length;
        //Add each word to the wordlist, as well as a separator
        wordList.push(
          msg.results[0].alternatives.map((alt) => {
            // Check if transcript exists, if not, create it
            if (!alt.transcript) {
              let transcript = '';
              alt.words.map((word) => (transcript = transcript + word.word + ' '));
              alt.transcript = transcript;
            }
            // Additional Check for to only add trancript words to wordList if There is not Typed Message
            if (msg.speakerIndex >= 0) {
              wordList = [...wordList, ...alt.transcript.trim().split(' ')];
            }
          })
        );
        // Populate the CSV Data
        let csvData = {
          idData: { messageID: msg['id'] },
          speakerType: msg['speaker_type'] ? msg['speaker_type'] : '',
          transcript: msg.results[0].alternatives.map((alt) => alt.transcript).join(' '),
          //"type": msg["type"],
          typedCorrections: msg.typedMessage ? msg.typedMessage : '',
          numberOfCorrections: msg.typedMessage
            ? this.levenshtein(
                msg.results[0].alternatives[0].transcript.trim().split(' '),
                msg.typedMessage.trim().split(' ')
              )
            : 0,
          confidence: msg.results[0].alternatives
            .map((alt) => alt['confidence'])
            .reduce((acc, conf) => (acc > conf ? acc : conf), 0.0)
            .toFixed(3),
          wordCount: wordCount,

          //"resultEndTime": msg.results[0]["resultEndTime"]["nanos"]
        };
        if (type === 'live' || this.timeDataInTranscript) {
          // Populate the time-related data
          let timestampCSV = [];
          csvData.idData.userID = msg['userId']
            ? msg['userId']
            : msg.results[0].alternatives[0].words[0].speakerTag;
          const parsedWords = msg.results[0].alternatives[0].words.map((word) =>
            JSON.stringify(
              type === 'live'
                ? this.parseWordData(word, timestamp, moment(msg['message_timestamp']))
                : this.parseWordData(word, timestamp, timestamp)
            )
          );
          if (parsedWords.length > 0) {
            const startOfMsg = msg.results[0].alternatives[0].words[0].startTime;
            const endOfMsg =
              msg.results[0].alternatives[0].words[msg.results[0].alternatives[0].words.length - 1]
                .endTime;
            // Calculate the time it takes for a message to finish
            let delta =
              parseInt(endOfMsg.seconds) +
              parseInt(endOfMsg.nanos) / 1000000000 -
              (parseInt(startOfMsg.seconds) + parseInt(startOfMsg.nanos) / 1000000000);
            csvData['Delta (s)'] = delta;
            // Calculate the words per minute
            csvData.wordsPerMinute = (wordCount / (delta / 60)).toFixed(3);
            timestampCSV = [
              parsedWords.map((entry) => {
                let temp_data = JSON.parse(entry);
                temp_data.timestamp = moment(temp_data.timestamp).format('HH:mm:ss:SSS');
                return JSON.stringify(temp_data);
              }),
            ];
            // Join all the words by spaces
            csvData.wordData = timestampCSV.join(' ');
          }
        }
        csvData.idData = JSON.stringify(csvData.idData);
        return csvData;
      });
    const fileTimestampFormatted = moment(timestamp).format('MMM DD YYYY, hh-mm-ss');
    const options = {
      fieldSeparator: ',',
      filename: fileTimestampFormatted,
      quoteStrings: '"',
      decimalSeparator: '.',
      showLabels: false, // Changed this to true as this causes problems in output file generation in new versions
      showTitle: true,
      title: fileTimestampFormatted,
      useTextFile: false,
      useBom: true,
      useKeysAsHeaders: true,
    };
    const csvExporter = new ExportToCsv(options);
    csvExporter.generateCsv(formattedData);
    options.title = `Output Comparison Data ${fileTimestampFormatted}`;
    options.filename = `Output Comparison Data ${fileTimestampFormatted}`;
    // Removing this as this causes problems in output file generation in new versions
    // options.useKeysAsHeaders = false;
    let numberOfCols = 10;
    let currentRow = [];
    let recordingTranscriptData = [];
    let blankArray = Array(numberOfCols).fill(' ');
    for (const [idx, element] of wordList.entries()) {
      if (!(idx % numberOfCols) && idx > 0) {
        recordingTranscriptData.push(
          ...[
            ['Speaker H', ...blankArray],
            ['Output', ...currentRow],
            ['Speaker HH', ...blankArray],
            [...blankArray, ''],
          ]
        );
        currentRow = [];
      }
      currentRow.push(element);
    }
    recordingTranscriptData.push(
      ...[
        ['Speaker H', ...blankArray],
        ['Output', ...currentRow, ...blankArray.slice(wordList.length % numberOfCols)],
        ['Speaker HH', ...blankArray],
        [...blankArray, ''],
      ]
    );

    // (new ExportToCsv(options)).generateCsv(recordingTranscriptData);
    // Creating a manual CSV Content file as previous file generation led to errors
    let manualCsvContent = `Output Comparison Data ${fileTimestampFormatted}\n`;
    // Adding an extra row at the top to maintain functionality
    manualCsvContent += '\n';

    // Add each row
    for (const row of recordingTranscriptData) {
      manualCsvContent += row.join(',') + '\n';
    }

    // Download using standard browser APIs
    const blob = new Blob([manualCsvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `Output Comparison Data ${fileTimestampFormatted}.csv`;
    link.click();

    console.log('recordingTranscript', recordingTranscriptData);
  }
}
export default ASRToCSV;
