from collections import Counter

# from WordErrorRate import wer
import jiwer
import re
import os



def evaluate(filename, debug):
    """
    Method to calculate the Word error rate (WER), 
    Match error rate (MER) and, Word information loss (WIL).

    :filename: name of the csv file to be evaluated.
    :debug: (Boolean) True if details of calculations are required else False.
    """ 
    with open(filename) as f:
        f.readline()
        f.readline()
        current_line = f.readline()
        hypothesis = []
        reference = []
        while current_line != "":
            hearing = current_line
            output = f.readline()
            hard_of_hearing = f.readline().strip().split(",")[1:]
            hearing = current_line.strip().split(",")[1:]
            output = output.strip().split(",")[1:]
            spacer = f.readline()
            current_line = f.readline()
            #reference.append(" ".join(output))
            [reference.append(x) for x in output]
            current_hypothesis = []
            for i in range(len(output)):
                if hearing[i] and hearing[i] != " " and hearing[i] != '':
                    hypothesis.append(hearing[i])
                    #current_hypothesis.append(hearing[i])
                elif hard_of_hearing[i] != '':
                    hypothesis.append(hard_of_hearing[i])
                    #current_hypothesis.append(hard_of_hearing[i])
                else:
                    hypothesis.append(" ")
            #hypothesis.append(" ".join(current_hypothesis))
        #print(reference)
        #print(hypothesis)
        hypothesis = [instance.replace(" ", "_") if instance != '' else "_" for instance in hypothesis]
        reference = [instance.replace(" ", "_") if instance != '' else "_" for instance in reference]
        #print(len(reference))
        #print(len(hypothesis))
        if debug:
            calculateUsingDebugger(reference, hypothesis)
        else:
            calculateMetrics(reference, hypothesis)


def wer(ref, hyp, debug=True):
    error_index = []
    ref = re.sub(r'[^\w\s]', '', ref)
    r = ref.split()
    hyp = re.sub(r'[^\w\s]', '', hyp)
    h = hyp.split()
    # costs will holds the costs, like in the Levenshtein distance algorithm
    costs = [[0 for inner in range(len(h) + 1)] for outer in range(len(r) + 1)]
    # backtrace will hold the operations we've done.
    # so we could later backtrace, like the WER algorithm requires us to.
    backtrace = [[0 for inner in range(len(h) + 1)] for outer in range(len(r) + 1)]

    OP_OK = 0
    OP_SUB = 1
    OP_INS = 2
    OP_DEL = 3
    DEL_PENALTY = 1
    INS_PENALTY = 1
    SUB_PENALTY = 1
    incorrect_words = []
    # First column represents the case where we achieve zero
    # hypothesis words by deleting all reference words.
    for i in range(1, len(r) + 1):
        costs[i][0] = DEL_PENALTY * i
        backtrace[i][0] = OP_DEL

    # First row represents the case where we achieve the hypothesis
    # by inserting all hypothesis words into a zero-length reference.
    for j in range(1, len(h) + 1):
        costs[0][j] = INS_PENALTY * j
        backtrace[0][j] = OP_INS

    # computation
    for i in range(1, len(r) + 1):
        for j in range(1, len(h) + 1):
            if r[i - 1] == h[j - 1]:
                costs[i][j] = costs[i - 1][j - 1]
                backtrace[i][j] = OP_OK
            else:
                substitutionCost = costs[i - 1][j - 1] + SUB_PENALTY  # penalty is always 1
                insertionCost = costs[i][j - 1] + INS_PENALTY  # penalty is always 1
                deletionCost = costs[i - 1][j] + DEL_PENALTY  # penalty is always 1

                costs[i][j] = min(substitutionCost, insertionCost, deletionCost)
                if costs[i][j] == substitutionCost:
                    backtrace[i][j] = OP_SUB
                elif costs[i][j] == insertionCost:
                    backtrace[i][j] = OP_INS
                else:
                    backtrace[i][j] = OP_DEL

    # back trace though the best route:
    i = len(r)
    j = len(h)
    numSub = 0
    numDel = 0
    numIns = 0
    numCor = 0
    if debug:
        print("OP\tREF\tHYP")
        lines = []
    while i > 0 or j > 0:
        if backtrace[i][j] == OP_OK:
            numCor += 1
            i -= 1
            j -= 1
            if debug:
                lines.append("OK\t" + r[i] + "\t" + h[j])
        elif backtrace[i][j] == OP_SUB:
            numSub += 1
            i -= 1
            j -= 1
            if debug:
                incorrect_words.append(r[i])
                lines.append("SUB\t" + r[i] + "\t" + h[j])
                error_index.append(j)
        elif backtrace[i][j] == OP_INS:
            numIns += 1
            j -= 1
            if debug:
                incorrect_words.append(r[i])
                lines.append("INS\t" + "****" + "\t" + h[j])
                error_index.append(j)
        elif backtrace[i][j] == OP_DEL:
            numDel += 1
            i -= 1
            if debug:
                incorrect_words.append(r[i])
                lines.append("DEL\t" + r[i] + "\t" + "****")
                error_index.append(j)
    print("Hypothesis: " + str(h))
    print("Reference: " + str(r))

    if debug:
        lines = reversed(lines)
        for line in lines:
            print(line)
        print("#cor " + str(numCor))
        print("#sub " + str(numSub))
        print("#del " + str(numDel))
        print("#ins " + str(numIns))
    wer_result = round((numSub + numDel + numIns) / (float)(len(r)), 3)
    return


def calculateUsingDebugger(groundTruths, hypothesis):
    groundTruths = jiwer.ToLowerCase()(groundTruths)
    groundTruths = jiwer.Strip()(groundTruths)
    # groundTruths = jiwer.RemovePunctuation()(groundTruths)
    # groundTruths = jiwer.RemoveMultipleSpaces()(groundTruths)
    groundTruths = jiwer.RemoveWhiteSpace(replace_by_space=True)(groundTruths)

    hypothesis = jiwer.ToLowerCase()(hypothesis)
    hypothesis = jiwer.Strip()(hypothesis)
    # hypothesis = jiwer.RemovePunctuation()(hypothesis)
    # hypothesis = jiwer.RemoveMultipleSpaces()(hypothesis)
    hypothesis = jiwer.RemoveWhiteSpace(replace_by_space=True)(hypothesis)
    for l1, l2 in zip(groundTruths, hypothesis):
        wer(l1, l2)
    return


def calculateMetrics(groundTruths, hypothesis):
    transformation = jiwer.Compose([
        jiwer.ToLowerCase(),
        jiwer.RemoveWhiteSpace(replace_by_space=True),
        jiwer.RemoveMultipleSpaces(),
        jiwer.ReduceToListOfListOfWords(word_delimiter=" "),
    ])
    total_wer, total_mer, total_wil = 0, 0, 0
    num_of_inputs = len(hypothesis)
    #print("Total number of samples: " + str(num_of_inputs))
    for l1, l2 in zip(groundTruths, hypothesis):
        out_wer = jiwer.wer(l1, l2, truth_transform=transformation, hypothesis_transform=transformation)
        out_mer = jiwer.mer(l1, l2, truth_transform=transformation, hypothesis_transform=transformation)
        out_wil = jiwer.wil(l1, l2, truth_transform=transformation, hypothesis_transform=transformation)
        total_wer += out_wer
        total_mer += out_mer
        total_wil += out_wil
    print("Average Word Error Rate: " + str(total_wer / num_of_inputs))
    print("Average Match Error Rate: " + str(total_mer / num_of_inputs))
    print("Average Word Information Lost: " + str(total_wil / num_of_inputs))
    return

filenames = os.listdir('./data')
for filename in filenames:
    if filename.startswith("."):  # Skip hidden files like .DS_Store
        continue
    print("\nNow Evaluating", filename)
    filepath = "./data/" + filename
    evaluate(filepath, debug=False)