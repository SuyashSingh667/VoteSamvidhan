import express from 'express';
import cors from 'cors';
import crypto from 'node:crypto';
import path from 'node:path';

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use((req, res, next) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private, max-age=0');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    next();
});

app.get('/', (req, res) => {
    res.sendFile(path.resolve('index.html'));
});

app.get('/tailwind.css', (req, res) => {
    res.setHeader('Content-Type', 'text/css');
    res.sendFile(path.resolve('tailwind.css'));
});

app.use(express.static('.'));
app.get('/favicon.ico', (req, res) => res.status(204).end());

function sha256(msg) {
    return crypto.createHash('sha256').update(String(msg)).digest('hex');
}

// Memory Database Store
let blocksStore = [];
let votesStore = [];
let usedVotersStore = new Set();

function seedInitialChain() {
    if (blocksStore.length > 0) return;

    const genesis = {
        index: 0,
        type: 'GENESIS',
        votes: [],
        prevHash: '0'.repeat(64),
        timestamp: Date.now() - 36000000,
        constituency: 'New Delhi-01',
        election: 'Lok Sabha General Election 2026',
        valid: true
    };
    genesis.merkleRoot = sha256('GENESIS');
    genesis.hash = sha256(JSON.stringify({ ...genesis, hash: undefined }));

    blocksStore.push(genesis);

    const sampleBlocks = [
        {
            index: 1, type: 'CANDIDATE_VOTE', constituency: 'New Delhi-01', candidate: 'C1', receipt: 'VS-LS-2026-981245', salt: 's1', tsOffset: 32000000
        },
        {
            index: 2, type: 'CANDIDATE_VOTE', constituency: 'New Delhi-01', candidate: 'C2', receipt: 'VS-LS-2026-981246', salt: 's2', tsOffset: 28000000
        },
        {
            index: 3, type: 'CANDIDATE_VOTE', constituency: 'New Delhi-01', candidate: 'C1', receipt: 'VS-LS-2026-981247', salt: 's3', tsOffset: 24000000
        },
        {
            index: 4, type: 'CANDIDATE_VOTE', constituency: 'New Delhi-01', candidate: 'C3', receipt: 'VS-LS-2026-981248', salt: 's4', tsOffset: 20000000
        },
        {
            index: 5, type: 'CANDIDATE_VOTE', constituency: 'New Delhi-01', candidate: 'C4', receipt: 'VS-LS-2026-981249', salt: 's5', tsOffset: 16000000
        }
    ];

    let prevHash = genesis.hash;

    for (const sb of sampleBlocks) {
        const timestamp = Date.now() - sb.tsOffset;
        const voteHash = sha256(`${sb.receipt}:${sb.candidate}:${sb.salt}:${timestamp}`);

        const formattedVote = {
            receiptCode: sb.receipt,
            voteHash: voteHash,
            candidateId: sb.candidate,
            constituency: sb.constituency,
            ts: timestamp,
            salt: sb.salt
        };

        votesStore.push({ ...formattedVote, blockIndex: sb.index });

        const merkleRoot = sha256(voteHash);
        const blockStructure = {
            index: sb.index,
            type: sb.type,
            votes: [formattedVote],
            prevHash: prevHash,
            merkleRoot: merkleRoot,
            timestamp: timestamp,
            constituency: sb.constituency,
            valid: true
        };

        const currentHash = sha256(JSON.stringify({ ...blockStructure, hash: undefined }));

        blocksStore.push({
            ...blockStructure,
            hash: currentHash
        });

        prevHash = currentHash;
    }
}

seedInitialChain();

// ── API ENDPOINTS ──────────────────────────────────────────

app.get('/api/blockchain', (req, res) => {
    try {
        res.json({ blocks: blocksStore });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.get('/api/tally', (req, res) => {
    try {
        const c1Count = votesStore.filter(v => v.candidateId === 'C1').length;
        const c2Count = votesStore.filter(v => v.candidateId === 'C2').length;
        const c3Count = votesStore.filter(v => v.candidateId === 'C3').length;
        const c4Count = votesStore.filter(v => v.candidateId === 'C4').length;

        res.json({
            localVotesC1: c1Count,
            localVotesC2: c2Count,
            localVotesC3: c3Count,
            localVotesC4: c4Count,
            localVotesVS: 0,
            totalLocalVotes: votesStore.length
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.post('/api/vote', (req, res) => {
    try {
        const { candidateId, constituency, voterToken } = req.body;
        if (!candidateId) {
            return res.status(400).json({ error: 'candidateId is required' });
        }

        if (voterToken && usedVotersStore.has(voterToken)) {
            return res.status(400).json({ error: 'Vote already recorded for this ID.' });
        }
        if (voterToken) usedVotersStore.add(voterToken);

        const lastBlock = blocksStore[blocksStore.length - 1];
        const nextIndex = lastBlock ? lastBlock.index + 1 : 0;
        const prevHash = lastBlock ? lastBlock.hash : '0'.repeat(64);
        const timestamp = Date.now();
        const randomReceiptNum = Math.floor(100000 + Math.random() * 900000);
        const receiptCode = `VS-LS-2026-${randomReceiptNum}`;
        const salt = sha256(Math.random() + Date.now().toString()).slice(0, 16);
        const voteHash = sha256(`${receiptCode}:${candidateId}:${salt}:${timestamp}`);

        const voteObj = {
            receiptCode,
            voteHash,
            candidateId,
            constituency: constituency || 'New Delhi-01',
            ts: timestamp,
            salt
        };

        votesStore.push({ ...voteObj, blockIndex: nextIndex });

        const merkleRoot = sha256(voteHash);
        const blockStructure = {
            index: nextIndex,
            type: 'CANDIDATE_VOTE',
            votes: [voteObj],
            prevHash,
            merkleRoot,
            timestamp,
            constituency: constituency || 'New Delhi-01',
            valid: true
        };

        const hash = sha256(JSON.stringify({ ...blockStructure, hash: undefined }));
        const newBlock = { ...blockStructure, hash };

        blocksStore.push(newBlock);

        res.json({
            success: true,
            receiptCode,
            blockIndex: nextIndex,
            blockHash: hash
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.post('/api/audit/verify', (req, res) => {
    try {
        let allValid = true;
        for (let i = 1; i < blocksStore.length; i++) {
            const b = blocksStore[i];
            const prev = blocksStore[i - 1];

            const blockData = {
                index: b.index,
                type: b.type,
                votes: b.votes,
                prevHash: b.prevHash,
                merkleRoot: b.merkleRoot,
                timestamp: b.timestamp,
                constituency: b.constituency,
                valid: true
            };

            const recomputed = sha256(JSON.stringify({ ...blockData, hash: undefined }));
            const ok = (recomputed === b.hash) && (b.prevHash === prev.hash);

            b.valid = ok;
            if (!ok) allValid = false;
        }

        res.json({ valid: allValid });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.post('/api/audit/tamper', (req, res) => {
    try {
        const b2 = blocksStore.find(b => b.index === 2);
        if (!b2) return res.status(404).json({ error: 'Block 2 not found to tamper' });

        b2.hash = 'tampered' + b2.hash.slice(8);
        b2.valid = false;

        for (let i = 2; i < blocksStore.length; i++) {
            blocksStore[i].valid = false;
        }

        res.json({ success: true });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.post('/api/audit/restore-integrity', (req, res) => {
    try {
        let prevHash = '0'.repeat(64);
        for (const block of blocksStore) {
            const payload = JSON.stringify({
                index: block.index,
                type: block.type,
                prevHash,
                timestamp: block.timestamp,
                constituency: block.constituency
            });
            const correctHash = sha256(payload);
            block.hash = correctHash;
            block.prevHash = prevHash;
            block.valid = true;
            prevHash = correctHash;
        }

        res.json({ success: true });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

if (process.env.NODE_ENV !== 'production' || !process.env.VERCEL) {
    app.listen(PORT, () => {
        console.log(`VoteSamvidhan 2.0 backend server running on http://localhost:${PORT}`);
    });
}

export default app;
