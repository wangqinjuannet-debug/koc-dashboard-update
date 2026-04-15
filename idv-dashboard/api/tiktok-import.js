module.exports = async function handler(req, res) {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

    if (req.method === 'OPTIONS') return res.status(200).end();
    if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

    try {
        const { data, tag } = req.body;

        const processed = data.map(item => {
            const views = parseInt(item.views || item.playCount || 0);
            const likes = parseInt(item.likes || item.diggCount || 0);
            const comments = parseInt(item.comments || item.commentCount || 0);
            const shares = parseInt(item.shares || item.shareCount || 0);
            const favorites = parseInt(item.favorites || item.collectCount || 0);
            const engagementRate = views > 0 ? ((likes + comments + shares + favorites) / views) : 0;
            const authorId = item.authorId || item.author || item.authorUniqueId || '';

            return {
                video_url: item.videoUrl || item.video_url || '',
                platform: 'TikTok',
                video_type: 'Short',
                publish_date: item.publishDate || item.publish_date || item.createTime || '',
                title: item.title || item.desc || '',
                description: item.description || item.desc || '',
                views, likes, comments, shares, favorites,
                author_id: authorId,
                author_url: item.authorUrl || item.author_url ||
                    (authorId ? `https://www.tiktok.com/@${authorId}` : ''),
                author_followers: parseInt(item.authorFollowers || item.followerCount || 0),
                engagement_rate: Math.round(engagementRate * 1000000) / 1000000,
                tag: tag || '',
            };
        });

        return res.status(200).json({ success: true, data: processed, count: processed.length });
    } catch (error) {
        return res.status(500).json({ success: false, error: error.message });
    }
};