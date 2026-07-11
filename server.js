import express from 'express';
import cors from 'cors';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use(express.static('.')); // Serve static frontend files (index.html)

// Initialize native SQLite database
const db = new DatabaseSync('votechain.db');

// Helper to compute SHA-256
function sha256(msg) {
    return crypto.createHash('sha256').update(String(msg)).digest('hex');
}

// ── DATABASE INITIALIZATION ────────────────────────────────
function initDatabase() {
    // Create blocks table
    db.exec(`
        CREATE TABLE IF NOT EXISTS blocks (
            idx INTEGER PRIMARY KEY,
            type TEXT NOT NULL,
            hash TEXT NOT NULL,
            prev_hash TEXT NOT NULL,
            merkle_root TEXT NOT NULL,
            timestamp INTEGER NOT NULL,
            constituency TEXT NOT NULL,
            valid INTEGER NOT NULL
        )
    `);

    // Create votes table
    db.exec(`
        CREATE TABLE IF NOT EXISTS votes (
            receipt_code TEXT PRIMARY KEY,
            vote_hash TEXT NOT NULL,
            candidate_id TEXT NOT NULL,
            constituency TEXT NOT NULL,
            timestamp INTEGER NOT NULL,
            salt TEXT NOT NULL,
            block_index INTEGER NOT NULL,
            FOREIGN KEY(block_index) REFERENCES blocks(idx)
        )
    `);

    // Create used voters table
    db.exec(`
        CREATE TABLE IF NOT EXISTS used_voters (
            token TEXT PRIMARY KEY
        )
    `);
}

// Seed helper to populate initial state (Genesis + 12 sample blocks)
async function seedInitialChain() {
    // Check if database is empty
    const checkCount = db.prepare('SELECT COUNT(*) as count FROM blocks').get();
    if (checkCount.count > 0) {
        return; // Already seeded
    }

    console.log('Seeding initial blockchain database...');

    // 1. Genesis Block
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

    db.prepare(`
        INSERT INTO blocks (idx, type, hash, prev_hash, merkle_root, timestamp, constituency, valid)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
        genesis.index,
        genesis.type,
        genesis.hash,
        genesis.prevHash,
        genesis.merkleRoot,
        genesis.timestamp,
        genesis.constituency,
        genesis.valid ? 1 : 0
    );

    // 2. Sample Votes
    const sampleVotes = [
        { voter: 'SV001', cand: 'C1', ts: Date.now() - 30000000 },
        { voter: 'SV002', cand: 'VS', ts: Date.now() - 28000000 },
        { voter: 'SV003', cand: 'C2', ts: Date.now() - 26000000 },
        { voter: 'SV004', cand: 'C3', ts: Date.now() - 24000000 },
        { voter: 'SV005', cand: 'VS', ts: Date.now() - 22000000 },
        { voter: 'SV006', cand: 'C1', ts: Date.now() - 20000000 },
        { voter: 'SV007', cand: 'C4', ts: Date.now() - 18000000 },
        { voter: 'SV008', cand: 'C2', ts: Date.now() - 16000000 },
        { voter: 'SV009', cand: 'VS', ts: Date.now() - 14000000 },
        { voter: 'SV010', cand: 'C3', ts: Date.now() - 12000000 },
        { voter: 'SV011', cand: 'C1', ts: Date.now() - 10000000 },
        { voter: 'SV012', cand: 'C2', ts: Date.now() - 8000000 },
    ];

    let prevHash = genesis.hash;

    for (let i = 0; i < sampleVotes.length; i++) {
        const v = sampleVotes[i];
        const blockIdx = i + 1;
        const salt = Math.random().toString(36).slice(2);
        const voterToken = sha256(v.voter + '4782'); // simulated credentials
        const receiptCode = sha256(`${v.cand}|${voterToken}|${salt}|${v.ts}`);
        const voteHash = sha256(`${voterToken}|${v.cand}|${v.ts}`);

        // Insert into used_voters
        db.prepare('INSERT OR IGNORE INTO used_voters (token) VALUES (?)').run(voterToken);

        const merkleRoot = sha256(voteHash);
        const block = {
            index: blockIdx,
            type: 'VOTE',
            votes: [{ receiptCode, voteHash, candidateId: v.cand, constituency: 'New Delhi-01', ts: v.ts, salt }],
            prevHash: prevHash,
            merkleRoot,
            timestamp: v.ts,
            constituency: 'New Delhi-01',
            valid: true
        };
        block.hash = sha256(JSON.stringify({ ...block, hash: undefined }));

        // Save block
        db.prepare(`
            INSERT INTO blocks (idx, type, hash, prev_hash, merkle_root, timestamp, constituency, valid)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
            block.index,
            block.type,
            block.hash,
            block.prevHash,
            block.merkleRoot,
            block.timestamp,
            block.constituency,
            block.valid ? 1 : 0
        );

        // Save vote
        db.prepare(`
            INSERT INTO votes (receipt_code, vote_hash, candidate_id, constituency, timestamp, salt, block_index)
            VALUES (?, ?, ?, ?, ?, ?, ?)
        `).run(
            receiptCode,
            voteHash,
            v.cand,
            'New Delhi-01',
            v.ts,
            salt,
            blockIdx
        );

        prevHash = block.hash;
    }

    console.log('Seeding complete. Initial blockchain configured.');
}

// Initialize tables and run seeding
initDatabase();
await seedInitialChain();


// ── API ROUTES ─────────────────────────────────────────────

// 1. Fetch entire blockchain
app.get('/api/blockchain', (req, res) => {
    try {
        const blocks = db.prepare('SELECT * FROM blocks ORDER BY idx ASC').all();
        const responseBlocks = blocks.map(b => {
            const votes = db.prepare('SELECT * FROM votes WHERE block_index = ?').all(b.idx);
            const formattedVotes = votes.map(v => ({
                receiptCode: v.receipt_code,
                voteHash: v.vote_hash,
                candidateId: v.candidate_id,
                constituency: v.constituency,
                ts: v.timestamp,
                salt: v.salt
            }));
            return {
                index: b.idx,
                type: b.type,
                hash: b.hash,
                prevHash: b.prev_hash,
                merkleRoot: b.merkle_root,
                timestamp: b.timestamp,
                constituency: b.constituency,
                valid: b.valid === 1,
                votes: formattedVotes
            };
        });
        res.json(responseBlocks);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// 2. Voter session validation (Authentication)
app.post('/api/auth', (req, res) => {
    try {
        const { voterId, name, constituency, aadhaar } = req.body;
        if (!voterId || !aadhaar) {
            return res.status(400).json({ error: 'Missing Voter ID or Aadhaar' });
        }

        const token = sha256(voterId + aadhaar);
        
        // Check if token exists in used_voters table
        const check = db.prepare('SELECT 1 FROM used_voters WHERE token = ?').get(token);
        if (check) {
            return res.status(400).json({ error: 'This Voter ID has already voted. Double voting prevented.' });
        }

        res.json({ token, name, constituency, voterId });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// 3. Cast a vote
app.post('/api/vote', async (req, res) => {
    try {
        const { voterToken, candidateId, constituency } = req.body;
        if (!voterToken || !candidateId || !constituency) {
            return res.status(400).json({ error: 'Missing vote parameters' });
        }

        const validCandidates = ['C1', 'C2', 'C3', 'C4'];
        if (!validCandidates.includes(candidateId)) {
            return res.status(400).json({ error: 'Voting is only active for the Lok Sabha candidate ballot.' });
        }

        // Verify voter has not voted yet
        const check = db.prepare('SELECT 1 FROM used_voters WHERE token = ?').get(voterToken);
        if (check) {
            return res.status(400).json({ error: 'This Voter ID has already voted. Double voting prevented.' });
        }

        // Compute salt and hashes
        const salt = Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);
        const ts = Date.now();
        const receiptCode = sha256(`${candidateId}|${voterToken}|${salt}|${ts}`);
        const voteHash = sha256(`${voterToken}|${candidateId}|${ts}`);

        // Fetch last block
        const prevBlock = db.prepare('SELECT * FROM blocks ORDER BY idx DESC LIMIT 1').get();
        const blockIdx = prevBlock.idx + 1;

        // Build new block structure
        const merkleRoot = sha256(voteHash);
        const block = {
            index: blockIdx,
            type: 'VOTE',
            votes: [{ receiptCode, voteHash, candidateId, constituency, ts, salt }],
            prevHash: prevBlock.hash,
            merkleRoot,
            timestamp: ts,
            constituency,
            valid: true
        };
        block.hash = sha256(JSON.stringify({ ...block, hash: undefined }));

        // Insert voter token to prevent double voting
        db.prepare('INSERT INTO used_voters (token) VALUES (?)').run(voterToken);

        // Save block in database
        db.prepare(`
            INSERT INTO blocks (idx, type, hash, prev_hash, merkle_root, timestamp, constituency, valid)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
            block.index,
            block.type,
            block.hash,
            block.prevHash,
            block.merkleRoot,
            block.timestamp,
            block.constituency,
            1
        );

        // Save vote details
        db.prepare(`
            INSERT INTO votes (receipt_code, vote_hash, candidate_id, constituency, timestamp, salt, block_index)
            VALUES (?, ?, ?, ?, ?, ?, ?)
        `).run(
            receiptCode,
            voteHash,
            candidateId,
            constituency,
            ts,
            salt,
            blockIdx
        );

        res.json({
            receiptCode,
            blockIndex: blockIdx,
            timestamp: ts
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// 4. Live tally results from database
app.get('/api/tally', (req, res) => {
    try {
        const votes = db.prepare('SELECT candidate_id, block_index FROM votes JOIN blocks ON votes.block_index = blocks.idx WHERE blocks.valid = 1').all();
        let c1Count = 0;
        let c2Count = 0;
        let c3Count = 0;
        let c4Count = 0;
        let vsCount = 0;
        
        votes.forEach(v => {
            if (v.block_index > 12) {
                if (v.candidate_id === 'C1') c1Count++;
                if (v.candidate_id === 'C2') c2Count++;
                if (v.candidate_id === 'C3') c3Count++;
                if (v.candidate_id === 'C4') c4Count++;
                if (v.candidate_id === 'VS') vsCount++;
            }
        });

        const totalVotes = c1Count + c2Count + c3Count + c4Count + vsCount;

        res.json({
            localVotesC1: c1Count,
            localVotesC2: c2Count,
            localVotesC3: c3Count,
            localVotesC4: c4Count,
            localVotesVS: vsCount,
            totalVotes: totalVotes
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// 5. Public ledger audit link check (Validation)
app.post('/api/audit/validate', async (req, res) => {
    try {
        const blocks = db.prepare('SELECT * FROM blocks ORDER BY idx ASC').all();
        let allValid = true;

        for (let i = 1; i < blocks.length; i++) {
            const b = blocks[i];
            const prev = blocks[i - 1];

            // Reconstruct block structure to rehash
            const votes = db.prepare('SELECT * FROM votes WHERE block_index = ?').all();
            const formattedVotes = votes.map(v => ({
                receiptCode: v.receipt_code,
                voteHash: v.vote_hash,
                candidateId: v.candidate_id,
                constituency: v.constituency,
                ts: v.timestamp,
                salt: v.salt
            }));

            const blockData = {
                index: b.idx,
                type: b.type,
                votes: formattedVotes,
                prevHash: b.prev_hash,
                merkleRoot: b.merkle_root,
                timestamp: b.timestamp,
                constituency: b.constituency,
                valid: true
            };

            const recomputed = sha256(JSON.stringify({ ...blockData, hash: undefined }));
            const ok = (recomputed === b.hash) && (b.prev_hash === prev.hash);

            // Update status in db
            db.prepare('UPDATE blocks SET valid = ? WHERE idx = ?').run(ok ? 1 : 0, b.idx);
            
            if (!ok) {
                allValid = false;
            }
        }

        res.json({ valid: allValid });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// 6. Simulate a database tamper (break Block #2)
app.post('/api/audit/tamper', (req, res) => {
    try {
        const b2 = db.prepare('SELECT * FROM blocks WHERE idx = 2').get();
        if (!b2) {
            return res.status(404).json({ error: 'Block 2 not found to tamper' });
        }

        const tamperedHash = 'tampered' + b2.hash.slice(8);
        db.prepare('UPDATE blocks SET hash = ?, valid = 0 WHERE idx = 2').run(tamperedHash, 2);
        
        // Invalidate downstream blocks
        db.prepare('UPDATE blocks SET valid = 0 WHERE idx > 2').run();

        res.json({ success: true });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// 7. Restore Database back to valid seeded state
app.post('/api/audit/restore', async (req, res) => {
    try {
        db.exec('DROP TABLE IF EXISTS votes');
        db.exec('DROP TABLE IF EXISTS blocks');
        db.exec('DROP TABLE IF EXISTS used_voters');
        
        initDatabase();
        await seedInitialChain();
        
        res.json({ success: true });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// 8. Restore ONLY hash integrity — votes & voters remain intact
app.post('/api/audit/restore-integrity', async (req, res) => {
    try {
        const blocks = db.prepare('SELECT * FROM blocks ORDER BY idx ASC').all();
        const sha256 = data => require('crypto').createHash('sha256').update(data).digest('hex');

        let prevHash = '0'.repeat(64);
        for (const block of blocks) {
            const payload = JSON.stringify({
                index: block.idx,
                type: block.type,
                prevHash,
                timestamp: block.timestamp,
                constituency: block.constituency
            });
            const correctHash = sha256(payload);
            db.prepare('UPDATE blocks SET hash = ?, prev_hash = ?, valid = 1 WHERE idx = ?')
              .run(correctHash, prevHash, block.idx);
            prevHash = correctHash;
        }

        res.json({ success: true });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Start Server
app.listen(PORT, () => {
    console.log(`VoteSamvidhan 2.0 backend server running on http://localhost:${PORT}`);
});
