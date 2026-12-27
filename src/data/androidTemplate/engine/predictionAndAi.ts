export const BERRY_ENGINE_PART_PREDICTION = `    fun correctTypo(
        rawWord: String,
        isRussian: Boolean,
        learned: List<String>,
        contacts: List<String>,
        shiftMode: String = "off",
        externalWords: List<String> = emptyList(),
        blockedWords: Set<String> = emptySet()
    ): String? {
        if (rawWord.length < 2) return null
        val lower = rawWord.lowercase()
        val blocked = if (blockedWords.isEmpty()) emptySet() else blockedWords.map { it.trim().lowercase() }.toSet()
        fun isBlocked(w: String): Boolean = blocked.isNotEmpty() && blocked.contains(w.trim().lowercase())
        val typoMap = if (isRussian) RU_TYPOS else EN_TYPOS
        val direct = typoMap[lower]
        if (direct != null && !isBlocked(direct)) return matchCase(rawWord, direct, shiftMode)

        val index = if (isRussian) activeRuIndex else activeEnIndex
        val lexSet = index.wordSet
        val lexicon = index.words
        val masks = index.masks
        val extStore = if (isRussian) activeRuExternalStore else activeEnExternalStore
        val converted = convertWrongLayout(lower, isRussian)
        if (isKnownWord(rawWord, isRussian, learned, contacts, externalWords)) {
            return null
        }
        if (converted.isNotEmpty() && !isBlocked(converted) && (lexSet.contains(converted) ||
                (extStore != null && extStore.contains(converted)) ||
                learned.any { it.equals(converted, ignoreCase = true) } ||
                externalWords.any { it.equals(converted, ignoreCase = true) } ||
                contacts.any { it.equals(converted, ignoreCase = true) })
        ) {
            return matchCase(rawWord, converted, shiftMode)
        }

        if (lower.length < 3) return null
        val bucket = index.byFirstChar[lower[0]].orEmpty()
        val isPrefix = bucket.any { !isBlocked(it) && it.startsWith(lower) } ||
            (extStore != null && extStore.hasPrefix(lower)) ||
            learned.any { !isBlocked(it) && it.lowercase().startsWith(lower) } ||
            externalWords.any { !isBlocked(it) && it.lowercase().startsWith(lower) } ||
            contacts.any { !isBlocked(it) && it.lowercase().startsWith(lower) }
        if (isPrefix) return null

        val priority = (learned + externalWords + contacts).filterNot { isBlocked(it) }
        val maxAllowed = if (lower.length <= 4) 1 else 2
        val lowerMask = computeWordMask(lower)
        var best: String? = null
        var bestDist = Int.MAX_VALUE

        for (cand in priority) {
            val cl = cand.lowercase()
            if (abs(cl.length - lower.length) > maxAllowed) continue
            val cm = computeWordMask(cl)
            if (Integer.bitCount(lowerMask and cm.inv()) > maxAllowed ||
                Integer.bitCount(cm and lowerMask.inv()) > maxAllowed
            ) continue
            val d = editDistance(lower, cl)
            if (d in 1..maxAllowed && d < bestDist) {
                bestDist = d
                best = cand
                if (d == 1) break
            }
        }
        if (bestDist > 1) {
            for (i in lexicon.indices) {
                val cand = lexicon[i]
                if (isBlocked(cand)) continue
                if (abs(cand.length - lower.length) > maxAllowed) continue
                val cm = masks[i]
                if (Integer.bitCount(lowerMask and cm.inv()) > maxAllowed ||
                    Integer.bitCount(cm and lowerMask.inv()) > maxAllowed
                ) continue
                val d = editDistance(lower, cand)
                if (d in 1..maxAllowed && d < bestDist) {
                    bestDist = d
                    best = cand
                    if (d == 1) break
                }
            }
        }
        if (best == null && lower.length >= 5) {
            var bestPrefixScore = Int.MAX_VALUE
            for (cand in priority) {
                val cl = cand.lowercase()
                if (cl.length < 5 || cl.length >= lower.length) continue
                val tailLen = lower.length - cl.length
                if (tailLen > 3) continue
                val cm = computeWordMask(cl)
                if (Integer.bitCount(cm and lowerMask.inv()) > 1) continue
                val d = editDistance(lower.take(cl.length), cl)
                if (d <= 1) {
                    val score = d * 10 + tailLen
                    if (score < bestPrefixScore) {
                        bestPrefixScore = score
                        best = cand
                    }
                }
            }
            if (best == null) {
                for (i in lexicon.indices) {
                    val cand = lexicon[i]
                    if (isBlocked(cand)) continue
                    if (cand.length < 5 || cand.length >= lower.length) continue
                    val tailLen = lower.length - cand.length
                    if (tailLen > 3) continue
                    if (Integer.bitCount(masks[i] and lowerMask.inv()) > 1) continue
                    val d = editDistance(lower.take(cand.length), cand)
                    if (d <= 1) {
                        val score = d * 10 + tailLen
                        if (score < bestPrefixScore) {
                            bestPrefixScore = score
                            best = cand
                            if (d == 0 && tailLen == 1) break
                        }
                    }
                }
            }
        }
        return best?.let { matchCase(rawWord, it, shiftMode) }
    }

    private fun predictXt9Sloppy(
        prefix: String,
        isRussian: Boolean,
        index: LexiconIndex,
        learned: List<String>,
        externalWords: List<String>,
        contacts: List<String>,
        bigramBoosts: Map<String, Int>,
        limit: Int = 6
    ): List<Pair<String, Int>> {
        val lower = prefix.lowercase()
        if (lower.length < 2 || lower.length > 16) return emptyList()

        data class Beam(val node: Int, val penalty: Float)
        var beam = ArrayList<Beam>(48)
        beam.add(Beam(0, 0f))

        for (stepIdx in 0 until lower.length) {
            val typed = lower[stepIdx]
            val isFirst = stepIdx == 0
            val nextBest = HashMap<Int, Float>(64)

            fun pushState(node: Int, penalty: Float) {
                if (penalty > 2.4f) return
                val existing = nextBest[node]
                if (existing == null || penalty < existing) nextBest[node] = penalty
            }

            for (st in beam) {
                var chIdx = index.trieFirstChild[st.node]
                while (chIdx != -1) {
                    val edgeCh = index.trieChars[chIdx]
                    if (edgeCh == typed) {
                        pushState(chIdx, st.penalty)
                    } else {
                        val dist = getKeyDistance(typed, edgeCh, isRussian)
                        val maxD = if (isFirst) 1.35f else 1.85f
                        if (dist <= maxD) {
                            pushState(chIdx, st.penalty + (if (isFirst) 1.1f else 0.72f) + dist * 0.42f)
                        }
                    }
                    // Skip one missing letter in typed prefix
                    if (!isFirst && st.penalty <= 1.25f) {
                        var skipChild = index.trieFirstChild[chIdx]
                        while (skipChild != -1) {
                            if (index.trieChars[skipChild] == typed) {
                                pushState(skipChild, st.penalty + 1.12f)
                                break
                            }
                            skipChild = index.trieNextSibling[skipChild]
                        }
                    }
                    chIdx = index.trieNextSibling[chIdx]
                }
                // Tolerate extra accidental letter in typed prefix
                if (!isFirst && st.penalty <= 1.2f) {
                    pushState(st.node, st.penalty + 1.18f)
                }
            }
            if (nextBest.isEmpty()) break
            val sorted = nextBest.entries.sortedBy { it.value }.take(44)
            beam = ArrayList(sorted.size)
            for (e in sorted) beam.add(Beam(e.key, e.value))
        }

        val scored = HashMap<String, Int>(24)
        fun pushCandidate(word: String, sc: Int) {
            val existing = scored[word]
            if (existing == null || sc > existing) scored[word] = sc
        }

        for (st in beam) {
            val exactWi = index.trieWordIdx[st.node]
            if (exactWi >= 0) {
                val w = index.words[exactWi]
                val freqBonus = max(0f, 12f - exactWi * 0.002f)
                val bg = if ((bigramBoosts[w] ?: 0) > 0) 14 else 0
                val score = (98f - st.penalty * 14f + freqBonus + bg).toInt()
                pushCandidate(w, score)
            }
            for (wi in index.trieTopWords[st.node]) {
                val w = index.words[wi]
                val freqBonus = max(0f, 10f - wi * 0.002f)
                val bg = if ((bigramBoosts[w] ?: 0) > 0) 14 else 0
                val exactBonus = if (st.penalty == 0f) 5f else 0f
                val score = (93f - st.penalty * 14f + freqBonus + bg + exactBonus).toInt()
                pushCandidate(w, score)
            }
        }

        val lowerMask = computeWordMask(lower)
        fun scanPersonal(list: List<String>, baseScore: Int) {
            for (raw in list) {
                val cl = raw.trim().lowercase()
                if (cl.length < lower.length || cl.length > lower.length + 5) continue
                if (cl.startsWith(lower)) {
                    pushCandidate(raw.trim(), baseScore)
                    continue
                }
                if (abs(cl.length - lower.length) <= 1 && lower.length >= 2) {
                    val cm = computeWordMask(cl)
                    if (Integer.bitCount(lowerMask and cm.inv()) <= 1) {
                        val d = editDistance(lower, cl.take(lower.length))
                        if (d <= 1) pushCandidate(raw.trim(), baseScore - 8)
                    }
                }
            }
        }
        scanPersonal(learned, 104)
        scanPersonal(externalWords, 97)
        val extStore = if (isRussian) activeRuExternalStore else activeEnExternalStore
        if (extStore != null) {
            for (w in extStore.prefixMatches(lower, limit = 8, excludeExact = false)) {
                pushCandidate(w, 84)
            }
        }
        scanPersonal(contacts, 96)

        return scored.entries
            .sortedByDescending { it.value }
            .take(limit)
            .map { it.key to it.value }
    }

    fun predictT9(
        digits: String,
        isRussian: Boolean,
        shiftMode: String = "off",
        prevWord: String = "",
        aiWords: List<String> = emptyList(),
        learnedWords: List<String> = emptyList(),
        externalWords: List<String> = emptyList(),
        contactNames: List<String> = emptyList(),
        learnedBigrams: Map<String, Map<String, Int>> = emptyMap(),
        userDictionaries: Boolean = true,
        limit: Int = 8,
        blockedWords: Set<String> = emptySet()
    ): List<T9Candidate> {
        val cleanDigits = digits.filter { it in '2'..'9' }
        if (cleanDigits.isEmpty()) return emptyList()

        val blocked = if (blockedWords.isEmpty()) emptySet() else blockedWords.map { it.trim().lowercase() }.toSet()
        val index = if (isRussian) activeRuIndex else activeEnIndex
        val prevLower = prevWord.trim().lowercase()
        val staticBigrams = (if (isRussian) RU_BIGRAMS else EN_BIGRAMS)[prevLower].orEmpty()
        val learnedBgMap = if (userDictionaries) learnedBigrams[prevLower].orEmpty() else emptyMap()
        val results = LinkedHashMap<String, T9Candidate>()

        fun addCandidate(rawWord: String, score: Int, isBigram: Boolean = false) {
            val formatted = if (shiftMode == "caps") {
                rawWord.uppercase()
            } else if (shiftMode == "once") {
                capitalizeFirst(rawWord)
            } else rawWord
            val key = formatted.lowercase()
            if (blocked.isNotEmpty() && blocked.contains(key)) return
            val prev = results[key]
            if (prev == null || score > prev.score) {
                results[key] = T9Candidate(formatted, score, isBigram || prev?.isBigram == true)
            }
        }

        // 1. AI words matching this T9 digit sequence
        aiWords.forEachIndexed { idx, w ->
            val trimmed = w.trim()
            if (trimmed.isNotEmpty() && !trimmed.contains(' ')) {
                val wd = wordToT9Digits(trimmed, isRussian)
                if (wd == cleanDigits) addCandidate(trimmed, 126 - idx * 3)
                else if (wd.startsWith(cleanDigits)) addCandidate(trimmed, 114 - idx * 3)
            }
        }

        // 2. Learned, External & Contact words
        if (userDictionaries) {
            for (w in learnedWords) {
                val wd = wordToT9Digits(w, isRussian)
                if (wd == cleanDigits) addCandidate(w, 120, learnedBgMap.containsKey(w.lowercase()))
                else if (wd.startsWith(cleanDigits)) addCandidate(w, 102, learnedBgMap.containsKey(w.lowercase()))
            }
            for (w in externalWords) {
                val wd = wordToT9Digits(w, isRussian)
                if (wd == cleanDigits) addCandidate(w, 112, learnedBgMap.containsKey(w.lowercase()))
                else if (wd.startsWith(cleanDigits)) addCandidate(w, 94, learnedBgMap.containsKey(w.lowercase()))
            }
        }
        for (c in contactNames) {
            val wd = wordToT9Digits(c, isRussian)
            if (wd == cleanDigits) addCandidate(c, 114)
            else if (wd.startsWith(cleanDigits)) addCandidate(c, 92)
        }

        // 3. Exact & Prefix matches from T9 Trie
        val exactIndices = index.t9Exact[cleanDigits]
        if (exactIndices != null) {
            for (wi in exactIndices) {
                val w = index.words[wi]
                val freqBonus = max(0f, 18f - wi * 0.002f).toInt()
                val bgScore = if (learnedBgMap.containsKey(w)) 22 else if (staticBigrams.contains(w)) 15 else 0
                addCandidate(w, 96 + freqBonus + bgScore, bgScore > 0)
            }
        }

        var dNode = 0
        var walkOk = true
        val walkLen = min(14, cleanDigits.length)
        for (k in 0 until walkLen) {
            val slot = cleanDigits[k] - '2'
            if (slot !in 0..7) {
                walkOk = false
                break
            }
            val next = index.t9Children[dNode * 8 + slot]
            if (next == -1) {
                walkOk = false
                break
            }
            dNode = next
        }
        if (walkOk && dNode > 0) {
            for (wi in index.t9BestWords[dNode]) {
                val w = index.words[wi]
                val isExact = w.length == cleanDigits.length
                val freqBonus = max(0f, 14f - wi * 0.002f).toInt()
                val bgScore = if (learnedBgMap.containsKey(w)) 20 else if (staticBigrams.contains(w)) 14 else 0
                val base = if (isExact) 95 else 78
                addCandidate(w, base + freqBonus + bgScore, bgScore > 0)
            }
        }

        // 4. Learned bigram candidates matching digit sequence
        for ((nw, cnt) in learnedBgMap) {
            val wd = wordToT9Digits(nw, isRussian)
            if (wd == cleanDigits) addCandidate(nw, 122 + min(12, cnt * 2), isBigram = true)
            else if (wd.startsWith(cleanDigits)) addCandidate(nw, 100 + min(10, cnt * 2), isBigram = true)
        }
        for ((idx, nw) in staticBigrams.withIndex()) {
            val wd = wordToT9Digits(nw, isRussian)
            if (wd == cleanDigits) addCandidate(nw, 114 - idx * 2, isBigram = true)
            else if (wd.startsWith(cleanDigits)) addCandidate(nw, 96 - idx * 2, isBigram = true)
        }

        return results.values
            .sortedByDescending { it.score }
            .take(limit)
    }

    fun predict(
        beforeCursor: String,
        isRussian: Boolean,
        settings: BerrySettings,
        learnedWords: List<String>,
        aiWords: List<String> = emptyList(),
        aiCorrection: String? = null,
        shiftMode: String = "off",
        externalWords: List<String> = emptyList(),
        contactNames: List<String> = emptyList(),
        policy: InputPolicy = InputPolicy(),
        learnedBigrams: Map<String, Map<String, Int>> = emptyMap(),
        blockedWords: Set<String> = emptySet()
    ): PredictionResult {
        if (!policy.allowSuggestions) {
            return PredictionResult(emptyList(), emptyMap(), null)
        }
        val blocked = if (blockedWords.isEmpty()) emptySet() else blockedWords.map { it.trim().lowercase() }.toSet()
        val (currentWord, prevWord) = extractToken(beforeCursor)
        val lower = currentWord.lowercase()
        val prevLower = prevWord.lowercase()
        val activeLearned = if (settings.userDictionaries && policy.allowUserDictionary) {
            learnedWords.filterNot { blocked.contains(it.trim().lowercase()) }
        } else emptyList()
        val activeExternal = if (settings.userDictionaries && policy.allowUserDictionary) {
            externalWords.filterNot { blocked.contains(it.trim().lowercase()) }
        } else emptyList()
        val activeContacts = if (settings.suggestContactNames && policy.allowUserDictionary) {
            contactNames.filterNot { blocked.contains(it.trim().lowercase()) }
        } else emptyList()
        val activeBgMap = if (settings.userDictionaries && policy.allowUserDictionary) {
            learnedBigrams[prevLower].orEmpty()
        } else emptyMap()
        val index = if (isRussian) activeRuIndex else activeEnIndex
        val lexicon = index.words
        val bigrams = if (isRussian) RU_BIGRAMS else EN_BIGRAMS

        val rawAiFix = if (policy.allowAi) aiCorrection?.takeIf { it.isNotBlank() && !blocked.contains(it.trim().lowercase()) } else null
        val autocorrect = if (!policy.allowAutocorrect) {
            null
        } else if (rawAiFix != null) {
            matchCase(currentWord, rawAiFix, shiftMode)
        } else if (settings.autoCorrect && currentWord.length >= 2) {
            correctTypo(currentWord, isRussian, activeLearned, activeContacts, shiftMode, activeExternal, blocked)
        } else null

        val list = mutableListOf<PredictionCandidate>()
        fun add(word: String, score: Int, isAuto: Boolean = false, isEmoji: Boolean = false) {
            if (word.isBlank()) return
            if (!isEmoji && blocked.isNotEmpty() && blocked.contains(word.trim().lowercase())) return
            if (list.any { it.word.equals(word, ignoreCase = true) }) return
            list.add(PredictionCandidate(word, score, isAuto, isEmoji))
        }

        if (autocorrect != null) {
            add(autocorrect, 115, isAuto = true)
        }

        if (policy.allowAi) {
            aiWords.forEachIndexed { idx, w ->
                if (w.isNotBlank()) add(matchCase(currentWord, w.trim(), shiftMode), 108 - idx * 3)
            }
        }

        if (lower.isEmpty()) {
            if (activeBgMap.isNotEmpty()) {
                activeBgMap.entries.sortedByDescending { it.value }.take(4).forEachIndexed { idx, (w, _) ->
                    add(matchCase("", w, shiftMode), 103 - idx * 3)
                }
            }
            val next = bigrams[prevLower].orEmpty()
            next.forEachIndexed { idx, w -> add(matchCase("", w, shiftMode), 95 - idx * 5) }
            activeLearned.take(3).forEachIndexed { idx, w -> add(matchCase("", w, shiftMode), 80 - idx * 3) }
            activeExternal.take(2).forEachIndexed { idx, w -> add(matchCase("", w, shiftMode), 76 - idx * 2) }
            lexicon.take(8).forEachIndexed { idx, w -> add(matchCase("", w, shiftMode), 60 - idx * 2) }
        } else {
            activeLearned.filter { it.lowercase().startsWith(lower) && it.lowercase() != lower }
                .forEach { add(matchCase(currentWord, it, shiftMode), 96) }
            var extMatched = 0
            for (w in activeExternal) {
                val wl = w.lowercase()
                if (wl.startsWith(lower) && wl != lower) {
                    add(matchCase(currentWord, w, shiftMode), 92 - extMatched)
                    extMatched++
                    if (extMatched >= 10) break
                }
            }
            activeContacts.filter { it.lowercase().startsWith(lower) && it.lowercase() != lower }
                .forEach {
                    val formatted = if (shiftMode == "caps") it.uppercase() else it
                    add(formatted, 90)
                }
            var matched = 0
            for (w in lexicon) {
                if (w.startsWith(lower) && w != lower) {
                    val bgBoost = if (activeBgMap.containsKey(w)) 12 else 0
                    add(matchCase(currentWord, w, shiftMode), 86 - matched * 2 + bgBoost)
                    matched++
                    if (matched >= 10) break
                }
            }
            if (settings.userDictionaries && policy.allowUserDictionary) {
                val extStore = if (isRussian) activeRuExternalStore else activeEnExternalStore
                if (extStore != null) {
                    val storeMatches = extStore.prefixMatches(lower, limit = 10, excludeExact = true)
                    storeMatches.forEachIndexed { idx, w ->
                        if (blocked.isEmpty() || !blocked.contains(w)) {
                            add(matchCase(currentWord, w, shiftMode), 80 - idx)
                        }
                    }
                }
            }
            if (settings.xt9Enabled && lower.length >= 2) {
                val sloppy = predictXt9Sloppy(
                    prefix = lower,
                    isRussian = isRussian,
                    index = index,
                    learned = activeLearned,
                    externalWords = activeExternal,
                    contacts = activeContacts,
                    bigramBoosts = activeBgMap,
                    limit = 6
                )
                sloppy.forEachIndexed { idx, (w, sc) ->
                    if (!w.equals(lower, ignoreCase = true)) {
                        val boosted = if (matched == 0 && idx == 0) max(sc, 104) else sc
                        add(matchCase(currentWord, w, shiftMode), boosted)
                    }
                }
            }
        }

        val strip = list.sortedByDescending { it.score }.take(4).toMutableList()
        if (settings.emojiPrediction && policy.allowEmojiPrediction) {
            val key = lower.ifEmpty { prevLower }
            val emojis = EMOJI_KEYWORDS[key]
            if (!emojis.isNullOrEmpty()) {
                val pos = min(2, strip.size)
                strip.add(pos, PredictionCandidate(emojis[0], 99, isEmoji = true))
                if (strip.size > 4) strip.removeAt(strip.lastIndex)
            }
        }

        val flickMap = mutableMapOf<String, String>()
        for (cand in list.sortedByDescending { it.score }) {
            if (flickMap.size >= 3) break
            if (cand.isEmoji) continue
            val wl = cand.word.lowercase()
            if (wl == lower) continue
            val ch = if (lower.isEmpty()) wl.firstOrNull()
            else if (wl.startsWith(lower) && wl.length > lower.length) wl[lower.length]
            else wl[min(lower.length, wl.length - 1)]
            val keyId = if (ch == 'ё') "е" else ch?.toString()
            if (keyId != null && Regex("^[a-zа-я]$").matches(keyId) && !flickMap.containsKey(keyId)) {
                flickMap[keyId] = cand.word
            }
        }

        return PredictionResult(strip, flickMap, autocorrect)
    }

    private fun convertWrongLayout(word: String, toRussian: Boolean): String {
        val map = if (toRussian) EN_TO_RU else RU_TO_EN
        val sb = StringBuilder()
        for (c in word) {
            val mapped = map[c] ?: return ""
            sb.append(mapped)
        }
        return sb.toString()
    }

    private fun capitalizeFirst(word: String): String {
        if (word.isEmpty()) return word
        return word.replaceFirstChar { if (it.isLowerCase()) it.titlecase() else it.toString() }
    }

    private fun matchCase(template: String, replacement: String, shiftMode: String = "off"): String {
        if (replacement.isEmpty()) return replacement
        if (shiftMode == "caps") return replacement.uppercase()
        if (template.isEmpty()) {
            return if (shiftMode == "once") capitalizeFirst(replacement) else replacement
        }
        val letters = template.filter { it.isLetter() }
        if (letters.length > 1 && letters.all { it.isUpperCase() }) {
            return replacement.uppercase()
        }
        return if (template.first().isUpperCase()) {
            capitalizeFirst(replacement)
        } else {
            replacement
        }
    }

    fun applyVoiceCommands(rawText: String, isRussian: Boolean): String {
        var out = rawText.replace("\\r\\n", "\\n").trim()
        if (out.isEmpty()) return ""
        val rules = if (isRussian) {
            listOf(
                Regex("(^|[\\\\s,«\\"(\\\\n])вопросительный\\\\s+знак(?=$|[\\\\s.,!?;:»\\")\\\\n])", RegexOption.IGNORE_CASE) to "$1?",
                Regex("(^|[\\\\s,«\\"(\\\\n])восклицательный\\\\s+знак(?=$|[\\\\s.,!?;:»\\")\\\\n])", RegexOption.IGNORE_CASE) to "$1!",
                Regex("(^|[\\\\s,«\\"(\\\\n])точка\\\\s+с\\\\s+запятой(?=$|[\\\\s.,!?;:»\\")\\\\n])", RegexOption.IGNORE_CASE) to "$1;",
                Regex("(^|[\\\\s,«\\"(\\\\n])новая\\\\s+строка(?=$|[\\\\s.,!?;:»\\")\\\\n])", RegexOption.IGNORE_CASE) to "$1\\n",
                Regex("(^|[\\\\s,«\\"(\\\\n])новый\\\\s+абзац(?=$|[\\\\s.,!?;:»\\")\\\\n])", RegexOption.IGNORE_CASE) to "$1\\n",
                Regex("(^|[\\\\s,«\\"(\\\\n])запятая(?=$|[\\\\s.,!?;:»\\")\\\\n])", RegexOption.IGNORE_CASE) to "$1,",
                Regex("(^|[\\\\s,«\\"(\\\\n])точка(?=$|[\\\\s.,!?;:»\\")\\\\n])", RegexOption.IGNORE_CASE) to "$1.",
                Regex("(^|[\\\\s,«\\"(\\\\n])вопрос(?=$|[\\\\s.,!?;:»\\")\\\\n])", RegexOption.IGNORE_CASE) to "$1?",
                Regex("(^|[\\\\s,«\\"(\\\\n])двоеточие(?=$|[\\\\s.,!?;:»\\")\\\\n])", RegexOption.IGNORE_CASE) to "$1:",
                Regex("(^|[\\\\s,«\\"(\\\\n])тире(?=$|[\\\\s.,!?;:»\\")\\\\n])", RegexOption.IGNORE_CASE) to "$1 — ",
                Regex("(^|[\\\\s,«\\"(\\\\n])многоточие(?=$|[\\\\s.,!?;:»\\")\\\\n])", RegexOption.IGNORE_CASE) to "$1...",
                Regex("(^|[\\\\s,«\\"(\\\\n])абзац(?=$|[\\\\s.,!?;:»\\")\\\\n])", RegexOption.IGNORE_CASE) to "$1\\n"
            )
        } else {
            listOf(
                Regex("(^|[\\\\s,«\\"(\\\\n])question\\\\s+mark(?=$|[\\\\s.,!?;:»\\")\\\\n])", RegexOption.IGNORE_CASE) to "$1?",
                Regex("(^|[\\\\s,«\\"(\\\\n])exclamation\\\\s+(?:mark|point)(?=$|[\\\\s.,!?;:»\\")\\\\n])", RegexOption.IGNORE_CASE) to "$1!",
                Regex("(^|[\\\\s,«\\"(\\\\n])full\\\\s+stop(?=$|[\\\\s.,!?;:»\\")\\\\n])", RegexOption.IGNORE_CASE) to "$1.",
                Regex("(^|[\\\\s,«\\"(\\\\n])new\\\\s+line(?=$|[\\\\s.,!?;:»\\")\\\\n])", RegexOption.IGNORE_CASE) to "$1\\n",
                Regex("(^|[\\\\s,«\\"(\\\\n])new\\\\s+paragraph(?=$|[\\\\s.,!?;:»\\")\\\\n])", RegexOption.IGNORE_CASE) to "$1\\n",
                Regex("(^|[\\\\s,«\\"(\\\\n])comma(?=$|[\\\\s.,!?;:»\\")\\\\n])", RegexOption.IGNORE_CASE) to "$1,",
                Regex("(^|[\\\\s,«\\"(\\\\n])period(?=$|[\\\\s.,!?;:»\\")\\\\n])", RegexOption.IGNORE_CASE) to "$1.",
                Regex("(^|[\\\\s,«\\"(\\\\n])colon(?=$|[\\\\s.,!?;:»\\")\\\\n])", RegexOption.IGNORE_CASE) to "$1:",
                Regex("(^|[\\\\s,«\\"(\\\\n])semicolon(?=$|[\\\\s.,!?;:»\\")\\\\n])", RegexOption.IGNORE_CASE) to "$1;",
                Regex("(^|[\\\\s,«\\"(\\\\n])dash(?=$|[\\\\s.,!?;:»\\")\\\\n])", RegexOption.IGNORE_CASE) to "$1 — "
            )
        }
        for ((regex, repl) in rules) {
            out = regex.replace(out, repl)
        }
        out = out.replace(Regex("[ \\\\t]+([.,!?;:…])"), "$1")
        out = out.replace(Regex("([.,!?;:])(?=[A-Za-zА-Яа-яЁё0-9])"), "$1 ")
        out = out.replace(Regex("[ \\\\t]*\\\\n[ \\\\t]*"), "\\n")
        out = out.replace(Regex("[ \\\\t]{2,}"), " ").trim()
        return Regex("(^|[.!?…]\\\\s+|\\\\n\\\\s*)([a-zа-яё])", RegexOption.IGNORE_CASE).replace(out) { m ->
            m.groupValues[1] + m.groupValues[2].uppercase()
        }
    }

    fun buildVoiceInsertion(
        beforeCursor: String,
        afterCursor: String,
        dictatedText: String
    ): VoiceInsertionDelta {
        var clean = dictatedText.trim()
        if (clean.isEmpty()) return VoiceInsertionDelta("", beforeCursor)

        val shouldCap = beforeCursor.trim().isEmpty() ||
            Regex("[.!?…]\\\\s*$").containsMatchIn(beforeCursor) ||
            Regex("\\\\n\\\\s*$").containsMatchIn(beforeCursor)
        if (shouldCap) {
            val idx = clean.indexOfFirst { it.isLetter() }
            if (idx >= 0) {
                val ch = clean[idx]
                val up = if (ch.isLowerCase()) ch.titlecase() else ch.toString()
                clean = clean.substring(0, idx) + up + clean.substring(idx + 1)
            }
        }

        val startsWithPunct = clean.firstOrNull()?.let { it in ".,!?;:…)]»\\"\\n" || it == '\\'' } == true
        val needsLeadingSpace = beforeCursor.isNotEmpty() &&
            beforeCursor.lastOrNull()?.let { !(it.isWhitespace() || it in "([«\\"" || it == '\\'') } == true &&
            !startsWithPunct
        val needsTrailingSpace = !clean.endsWith("\\n") &&
            (afterCursor.isEmpty() || afterCursor.firstOrNull()?.let { !(it.isWhitespace() || it in ".,!?;:") } == true)

        val commit = buildString {
            if (needsLeadingSpace) append(' ')
            append(clean)
            if (needsTrailingSpace) append(' ')
        }
        return VoiceInsertionDelta(commit, beforeCursor + commit)
    }

    fun encodePcm16MonoToWav(pcmBytes: ByteArray, sampleRate: Int = 16000): ByteArray {
        val totalDataLen = pcmBytes.size + 36
        val byteRate = sampleRate * 2
        val out = ByteArrayOutputStream(44 + pcmBytes.size)
        fun writeIntLE(v: Int) {
            out.write(v and 0xff)
            out.write((v shr 8) and 0xff)
            out.write((v shr 16) and 0xff)
            out.write((v shr 24) and 0xff)
        }
        fun writeShortLE(v: Int) {
            out.write(v and 0xff)
            out.write((v shr 8) and 0xff)
        }
        out.write("RIFF".toByteArray(Charsets.US_ASCII))
        writeIntLE(totalDataLen)
        out.write("WAVEfmt ".toByteArray(Charsets.US_ASCII))
        writeIntLE(16) // PCM chunk size
        writeShortLE(1) // AudioFormat = PCM
        writeShortLE(1) // Mono
        writeIntLE(sampleRate)
        writeIntLE(byteRate)
        writeShortLE(2) // BlockAlign
        writeShortLE(16) // BitsPerSample
        out.write("data".toByteArray(Charsets.US_ASCII))
        writeIntLE(pcmBytes.size)
        out.write(pcmBytes)
        return out.toByteArray()
    }

    private val dpScratch = ThreadLocal.withInitial { IntArray(32 * 32) }

    private fun editDistance(a: String, b: String): Int {
        val m = a.length
        val n = b.length
        val stride = max(m, n) + 1
        val dp = if (stride <= 32) dpScratch.get()!! else IntArray(stride * stride)
        for (i in 0..m) dp[i * stride] = i
        for (j in 0..n) dp[j] = j
        for (i in 1..m) {
            val ca = a[i - 1]
            val row = i * stride
            val prev = (i - 1) * stride
            val prev2 = (i - 2) * stride
            for (j in 1..n) {
                val cb = b[j - 1]
                val cost = if (ca == cb) 0 else 1
                var best = minOf(dp[prev + j] + 1, dp[row + j - 1] + 1, dp[prev + j - 1] + cost)
                if (i > 1 && j > 1 && ca == b[j - 2] && a[i - 2] == cb) {
                    best = min(best, dp[prev2 + j - 2] + 1)
                }
                dp[row + j] = best
            }
        }
        return dp[m * stride + n]
    }

    // ---- Glide Typing (continuous swipe word decoder over XT9 lexicon) ----
    private fun glidePathLength(pts: List<Pair<Float, Float>>): Float {
        var len = 0f
        for (i in 1 until pts.size) {
            len += hypot(pts[i].first - pts[i - 1].first, pts[i].second - pts[i - 1].second)
        }
        return len
    }

    private fun resampleGlidePolyline(
        pts: List<Pair<Float, Float>>,
        count: Int = 24
    ): List<Pair<Float, Float>> {
        if (pts.isEmpty()) return emptyList()
        if (pts.size == 1 || count <= 1) {
            return List(max(1, count)) { pts[0] }
        }
        val total = glidePathLength(pts)
        if (total < 1e-4f) {
            return List(count) { pts[0] }
        }
        val step = total / (count - 1).toFloat()
        val out = ArrayList<Pair<Float, Float>>(count)
        out.add(pts[0])
        var acc = 0f
        var prevX = pts[0].first
        var prevY = pts[0].second
        var idx = 1
        while (idx < pts.size && out.size < count) {
            val curX = pts[idx].first
            val curY = pts[idx].second
            val seg = hypot(curX - prevX, curY - prevY)
            if (seg < 1e-5f) {
                idx++
                continue
            }
            if (acc + seg >= step) {
                val t = (step - acc) / seg
                val nx = prevX + (curX - prevX) * t
                val ny = prevY + (curY - prevY) * t
                out.add(nx to ny)
                prevX = nx
                prevY = ny
                acc = 0f
            } else {
                acc += seg
                prevX = curX
                prevY = curY
                idx++
            }
        }
        val last = pts.last()
        while (out.size < count) out.add(last)
        return out
    }

    private fun minDistToGlidePolyline(px: Float, py: Float, pts: List<Pair<Float, Float>>): Float {
        if (pts.isEmpty()) return Float.MAX_VALUE
        if (pts.size == 1) return hypot(px - pts[0].first, py - pts[0].second)
        var best = Float.MAX_VALUE
        for (i in 1 until pts.size) {
            val ax = pts[i - 1].first
            val ay = pts[i - 1].second
            val bx = pts[i].first
            val by = pts[i].second
            val dx = bx - ax
            val dy = by - ay
            val lenSq = dx * dx + dy * dy
            val d = if (lenSq < 1e-6f) {
                hypot(px - ax, py - ay)
            } else {
                val t = (((px - ax) * dx + (py - ay) * dy) / lenSq).coerceIn(0f, 1f)
                hypot(px - (ax + t * dx), py - (ay + t * dy))
            }
            if (d < best) best = d
        }
        return best
    }

    private fun collapseConsecutiveChars(word: String): List<Char> {
        val out = ArrayList<Char>(word.length)
        for (ch in word) {
            if (out.isEmpty() || out.last() != ch) out.add(ch)
        }
        return out
    }

    fun decodeGlide(
        points: List<Pair<Float, Float>>,
        keyCenters: Map<Char, Pair<Float, Float>>,
        isRussian: Boolean,
        prevWord: String = "",
        learnedWords: List<String> = emptyList(),
        externalWords: List<String> = emptyList(),
        learnedBigrams: Map<String, Map<String, Int>> = emptyMap(),
        maxResults: Int = 4,
        blockedWords: Set<String> = emptySet()
    ): List<String> {
        if (points.size < 2 || keyCenters.size < 2) return emptyList()
        val blocked = if (blockedWords.isEmpty()) emptySet() else blockedWords.map { it.trim().lowercase() }.toSet()

        // Estimate average nearest-neighbor spacing between rendered key centers
        var spacingSum = 0f
        var spacingCnt = 0
        val centerList = keyCenters.values.toList()
        for (i in centerList.indices) {
            var minD = Float.MAX_VALUE
            val a = centerList[i]
            for (j in centerList.indices) {
                if (i == j) continue
                val b = centerList[j]
                val d = hypot(a.first - b.first, a.second - b.second)
                if (d > 4f && d < minD) minD = d
            }
            if (minD < Float.MAX_VALUE) {
                spacingSum += minD
                spacingCnt++
            }
        }
        val unit = if (spacingCnt > 0) spacingSum / spacingCnt else 1f
        if (unit < 1e-3f) return emptyList()

        val normCenters = HashMap<Char, Pair<Float, Float>>(keyCenters.size + 2)
        for ((ch, pos) in keyCenters) {
            normCenters[ch.lowercaseChar()] = (pos.first / unit) to (pos.second / unit)
        }
        if (isRussian && !normCenters.containsKey('ё') && normCenters.containsKey('е')) {
            normCenters['ё'] = normCenters['е']!!
        }

        val normPts = points.map { (it.first / unit) to (it.second / unit) }
        val pathLen = glidePathLength(normPts)
        if (pathLen < 0.7f) return emptyList()

        val startPt = normPts.first()
        val endPt = normPts.last()
        val startHits = normCenters.entries
            .map { it.key to hypot(it.value.first - startPt.first, it.value.second - startPt.second) }
            .filter { it.second <= 1.05f }
            .sortedBy { it.second }
            .take(2)
        if (startHits.isEmpty()) return emptyList()

        val userResampled = resampleGlidePolyline(normPts, 24)
        val index = if (isRussian) activeRuIndex else activeEnIndex
        val totalLex = max(1, index.words.size).toFloat()

        val prevNorm = prevWord.lowercase().trim()
        val bigramSet = HashSet<String>()
        if (prevNorm.isNotEmpty()) {
            val staticBigrams = if (isRussian) RU_BIGRAMS else EN_BIGRAMS
            staticBigrams[prevNorm]?.forEach { bigramSet.add(it.lowercase()) }
            learnedBigrams[prevNorm]?.entries
                ?.sortedByDescending { it.value }
                ?.take(6)
                ?.forEach { bigramSet.add(it.key.lowercase()) }
        }

        val learnedSet = learnedWords.map { it.lowercase().trim() }.toHashSet()
        val startChars = startHits.map { it.first }.toHashSet()
        val seen = HashSet<String>(1024)
        val candidates = ArrayList<Pair<String, Float>>(24)

        fun evalWord(rawWord: String, isLearned: Boolean, isExternal: Boolean) {
            val w = rawWord.lowercase().trim()
            if (w.length < 2 || blocked.contains(w) || !seen.add(w)) return
            val firstPos = normCenters[w[0]] ?: return
            val lastPos = normCenters[w[w.length - 1]] ?: return
            val startDist = hypot(firstPos.first - startPt.first, firstPos.second - startPt.second)
            val endDist = hypot(lastPos.first - endPt.first, lastPos.second - endPt.second)
            if (startDist > 1.15f || endDist > 1.35f) return

            val uniq = collapseConsecutiveChars(w)
            val idealPts = ArrayList<Pair<Float, Float>>(uniq.size)
            for (c in uniq) {
                val p = normCenters[c] ?: return
                idealPts.add(p)
            }
            val idealLen = glidePathLength(idealPts)
            if (idealLen > 0.5f && pathLen > 0.8f) {
                val ratio = idealLen / pathLen
                if (ratio < 0.35f || ratio > 2.4f) return
            }
            val idealResampled = resampleGlidePolyline(idealPts, 24)
            var shapeSum = 0f
            for (k in 0 until 24) {
                shapeSum += hypot(
                    userResampled[k].first - idealResampled[k].first,
                    userResampled[k].second - idealResampled[k].second
                )
            }
            val shapeCost = shapeSum / 24f

            var missingPenalty = 0f
            if (idealPts.size >= 3) {
                for (j in 1 until idealPts.size - 1) {
                    val d = minDistToGlidePolyline(idealPts[j].first, idealPts[j].second, userResampled)
                    if (d > 1.05f) missingPenalty += (d - 1.05f) * 0.45f
                }
            }
            val lenPenalty = if (pathLen > 0.5f) {
                abs(ln(max(0.4f, idealLen) / pathLen)) * 0.14f
            } else 0f

            val rank = index.wordFreq[w] ?: index.words.size
            val freqBonus = when {
                isLearned -> 0.18f
                isExternal -> 0.10f
                else -> (1f - (rank.toFloat() / totalLex).coerceIn(0f, 1f)) * 0.18f
            }
            val bigramBonus = if (bigramSet.contains(w)) 0.22f else 0f

            val totalCost = shapeCost + startDist * 0.45f + endDist * 0.55f +
                missingPenalty + lenPenalty - freqBonus - bigramBonus
            if (totalCost <= 1.45f) {
                candidates.add(w to totalCost)
            }
        }

        for (w in learnedWords) {
            val lw = w.lowercase().trim()
            if (lw.length >= 2 && startChars.contains(lw[0])) evalWord(lw, isLearned = true, isExternal = false)
        }
        for (w in externalWords) {
            val lw = w.lowercase().trim()
            if (lw.length >= 2 && startChars.contains(lw[0])) {
                evalWord(lw, isLearned = learnedSet.contains(lw), isExternal = true)
            }
        }
        for ((ch, _) in startHits) {
            val bucket = index.byFirstChar[ch] ?: continue
            for (w in bucket) {
                evalWord(w, isLearned = learnedSet.contains(w), isExternal = false)
            }
        }

        return candidates.sortedBy { it.second }.take(maxResults).map { it.first }
    }

    fun detectTranslateLanguage(text: String): String {
        val cyr = Regex("[А-Яа-яЁё]").findAll(text).count()
        val lat = Regex("[A-Za-z]").findAll(text).count()
        return if (cyr >= lat && cyr > 0) "ru" else "en"
    }

    fun resolveTranslatePair(text: String, source: String): Pair<String, String> {
        return when (source) {
            "ru" -> "ru" to "en"
            "en" -> "en" to "ru"
            else -> {
                val detected = detectTranslateLanguage(text)
                if (detected == "ru") "ru" to "en" else "en" to "ru"
            }
        }
    }

    fun parseReleaseNotes(rawBody: String, maxItems: Int = 8): List<String> {
        if (rawBody.isBlank()) return emptyList()
        val result = mutableListOf<String>()
        val seen = mutableSetOf<String>()
        val cleanHtml = rawBody.replace(Regex("<!--[\\\\s\\\\S]*?-->"), "")
        for (rawLine in cleanHtml.split('\\n')) {
            if (result.size >= maxItems) break
            var line = rawLine.trim()
            if (line.isEmpty()) continue
            if (Regex("^#{1,6}\\\\s+").containsMatchIn(line)) continue
            if (Regex("^(-{3,}|\\\\*{3,}|_{3,})$").matches(line)) continue
            if (Regex("^(full changelog|sha256|checksums?)[:\\\\s]", RegexOption.IGNORE_CASE).containsMatchIn(line)) continue
            if (line.startsWith(">")) continue
            line = line
                .replace(Regex("^[-*+•]\\\\s+"), "")
                .replace(Regex("^\\\\d+[.)]\\\\s+"), "")
                .replace(Regex("\\\\[([^\\\\]]+)]\\\\([^)]+\\\\)"), "$1")
                .replace(Regex("[*_\`~]+"), "")
                .replace(Regex("\\\\s+"), " ")
                .trim()
            if (line.length < 4) continue
            val key = line.lowercase()
            if (seen.add(key)) {
                result.add(if (line.length > 160) line.take(157).trimEnd() + "…" else line)
            }
        }
        return result
    }

    const val DEFAULT_AUTO_UPDATE_INTERVAL_HOURS = 24
    val AUTO_UPDATE_INTERVAL_OPTIONS = listOf(0, 1, 6, 12, 24)

    fun normalizeAutoUpdateIntervalHours(raw: Int): Int {
        return if (raw in AUTO_UPDATE_INTERVAL_OPTIONS) raw else DEFAULT_AUTO_UPDATE_INTERVAL_HOURS
    }

    fun formatAutoUpdateIntervalLabel(hours: Int): String {
        val norm = normalizeAutoUpdateIntervalHours(hours)
        return if (norm == 0) "Выкл" else "$norm ч"
    }

    fun parseSemverTuple(tag: String?): Triple<Int, Int, Int>? {
        if (tag.isNullOrBlank()) return null
        val match = Regex("v?(\\\\d+)\\\\.(\\\\d+)\\\\.(\\\\d+)", RegexOption.IGNORE_CASE).find(tag.trim())
            ?: return null
        val major = match.groupValues[1].toIntOrNull() ?: return null
        val minor = match.groupValues[2].toIntOrNull() ?: return null
        val patch = match.groupValues[3].toIntOrNull() ?: return null
        return Triple(major, minor, patch)
    }

    fun isNewerVersion(latestTag: String?, currentVersion: String): Boolean {
        val latest = parseSemverTuple(latestTag) ?: return false
        val current = parseSemverTuple(currentVersion) ?: return false
        if (latest.first != current.first) return latest.first > current.first
        if (latest.second != current.second) return latest.second > current.second
        return latest.third > current.third
    }

    fun shouldAutoCheckUpdate(intervalHours: Int, lastCheckedAtMs: Long, nowMs: Long): Boolean {
        val interval = normalizeAutoUpdateIntervalHours(intervalHours)
        if (interval <= 0) return false
        if (lastCheckedAtMs <= 0L) return true
        if (lastCheckedAtMs > nowMs) return false
        return (nowMs - lastCheckedAtMs) >= interval.toLong() * 3_600_000L
    }

    fun formatLastCheckedRelative(lastCheckedAtMs: Long, nowMs: Long = System.currentTimeMillis()): String {
        if (lastCheckedAtMs <= 0L) return "никогда"
        val diffMs = (nowMs - lastCheckedAtMs).coerceAtLeast(0L)
        val diffMin = diffMs / 60_000L
        if (diffMin < 1L) return "только что"
        if (diffMin < 60L) return "$diffMin мин назад"
        val diffHours = diffMin / 60L
        if (diffHours < 24L) return "$diffHours ч назад"
        val diffDays = diffHours / 24L
        return "$diffDays дн назад"
    }

    fun ruPlural(n: Int, one: String, few: String, many: String): String {
        val abs = kotlin.math.abs(n)
        val mod100 = abs % 100
        val mod10 = abs % 10
        if (mod100 in 11..19) return many
        if (mod10 == 1) return one
        if (mod10 in 2..4) return few
        return many
    }

    fun formatBackupDiffSummary(
        metrics: List<BackupDiffMetric>,
        changedSettingsCount: Int,
        isMerge: Boolean
    ): String {
        val byKey = metrics.associateBy { it.key }
        val parts = mutableListOf<String>()
        fun pushDelta(key: String, one: String, few: String, many: String) {
            val m = byKey[key] ?: return
            when {
                m.added > 0 -> parts.add("+\${m.added} \${ruPlural(m.added, one, few, many)}")
                m.updated > 0 -> parts.add("~\${m.updated} \${ruPlural(m.updated, one, few, many)}")
                !isMerge && m.removed > 0 -> parts.add("−\${m.removed} \${ruPlural(m.removed, one, few, many)}")
            }
        }
        pushDelta("learnedWords", "слово", "слова", "слов")
        pushDelta("pinnedClipboard", "шаблон", "шаблона", "шаблонов")
        pushDelta("textShortcuts", "сокращение", "сокращения", "сокращений")
        pushDelta("bigrams", "биграмма", "биграммы", "биграмм")
        pushDelta("externalDictionaries", "словарь", "словаря", "словарей")
        pushDelta("quickPhrases", "фраза", "фразы", "фраз")
        pushDelta("blockedWords", "скрытое слово", "скрытых слова", "скрытых слов")
        if (changedSettingsCount > 0) {
            parts.add("\$changedSettingsCount \${ruPlural(changedSettingsCount, "настройка", "настройки", "настроек")}")
        }
        return if (parts.isNotEmpty()) parts.joinToString(", ") else "Без изменений"
    }

    const val AI_DEBOUNCE_AFTER_BOUNDARY_MS = 550L
    const val AI_DEBOUNCE_INITIAL_CONTEXT_MS = 650L
    const val AI_DEBOUNCE_WORD_PAUSE_MS = 1400L
    const val AI_MIN_WORD_LENGTH_FOR_PAUSE = 3
    const val AI_COOLDOWN_BASE_MS = 15_000L
    const val AI_COOLDOWN_MAX_MS = 60_000L

    private val AI_NUMERIC_ONLY_CHARS = "0123456789.,:;!?@#\$%^&*()-+=/\\\\[]{}<>\\"'«»—–• \\t\\n".toSet()
    private val AI_BOUNDARY_PUNCT_CHARS = ".!?,;:)}]»\\"'\\n".toSet()

    fun buildAiContextKey(
        isRussian: Boolean,
        tone: String,
        beforeCursor: String,
        currentWord: String
    ): String {
        val normBefore = beforeCursor.replace(Regex("[ \\t]+"), " ").takeLast(240)
        val normWord = currentWord.trim().lowercase().take(48)
        val lang = if (isRussian) "ru" else "en"
        return "\$lang|\$tone|\$normWord|\$normBefore"
    }

    fun evaluateAiPredictionGate(
        aiEnabled: Boolean,
        allowAi: Boolean,
        beforeCursor: String,
        currentWord: String,
        isT9Layout: Boolean,
        t9InputMode: String,
        hasActiveT9Session: Boolean,
        hasActiveMultitap: Boolean,
        cooldownUntilMs: Long = 0L,
        nowMs: Long = 0L
    ): AiGateDecision {
        if (!aiEnabled || !allowAi) return AiGateDecision(false, 0L, "disabled")
        if (cooldownUntilMs > nowMs) return AiGateDecision(false, 0L, "cooldown")

        if (isT9Layout) {
            if (t9InputMode == "numpad") return AiGateDecision(false, 0L, "t9_numpad")
            if (hasActiveT9Session) return AiGateDecision(false, 0L, "t9_composing")
            if (hasActiveMultitap) return AiGateDecision(false, 0L, "multitap_composing")
        }

        val trimmed = beforeCursor.trim()
        if (trimmed.isEmpty()) return AiGateDecision(false, 0L, "empty_no_context")

        if (beforeCursor.endsWith(' ') || beforeCursor.endsWith('\\t') || beforeCursor.endsWith('\\n')) {
            return AiGateDecision(true, AI_DEBOUNCE_AFTER_BOUNDARY_MS, "after_space")
        }
        if (trimmed.last() in AI_BOUNDARY_PUNCT_CHARS) {
            return AiGateDecision(true, AI_DEBOUNCE_AFTER_BOUNDARY_MS, "after_punctuation")
        }

        val word = currentWord.trim()
        if (word.isNotEmpty() && word.all { it in AI_NUMERIC_ONLY_CHARS }) {
            return AiGateDecision(false, 0L, "numeric_token")
        }
        if (word.length < AI_MIN_WORD_LENGTH_FOR_PAUSE) {
            return AiGateDecision(false, 0L, "mid_word")
        }
        if (isT9Layout) {
            return AiGateDecision(false, 0L, "mid_word")
        }
        return AiGateDecision(true, AI_DEBOUNCE_WORD_PAUSE_MS, "word_pause")
    }

    fun computeRateLimitCooldownMs(consecutive429s: Int): Long {
        val step = (consecutive429s - 1).coerceIn(0, 4)
        var mult = 1L
        repeat(step) { mult *= 2L }
        return (AI_COOLDOWN_BASE_MS * mult).coerceAtMost(AI_COOLDOWN_MAX_MS)
    }

`;
