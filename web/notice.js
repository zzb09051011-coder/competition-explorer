// Match common forms used in HK and Macao notices. Keep source URLs untouched.
const pairs='學学 賽赛 競竞 報报 徵征 門门 創创 設设 計计 專专 組组 對对 開开 辦办 參参 時时 間间 資资 臺台 國国 體体 攝摄 發发 獎奖 贊赞 寫写 藝艺 動动 區区 顯显 導导 郵邮 會会 長长 繪绘 畫画 舉举 團团 隊队 業业 項项 頁页 碩硕 讀读 職职 內内 歡欢 須须 屆届 從从 眾众 請请 網网 紙纸 誌志 啓启 啟启 結结 選选 總总 機机 館馆 詩诗 詞词 傳传 產产 數数 尋寻 歷历 實实 遊游 齡龄 於于 僅仅 處处 運运 籃篮 電电 視视 頻频 質质 來来 樂乐 圖图 華华 備备 線线 驗验 聞闻 佈布 閉闭 還还 進进 戰战 軍军 黨党 與与 論论 約约 術术 風风 節节 標标 語语 書书 費费 經经 應应 閱阅 為为 爲为 證证 畢毕 達达 環环 級级 響响 稱称 園园 議议 灣湾 僑侨 確确 轉转 併并 別别 織织 擇择 愛爱 續续 獲获 評评 審审 遞递 彙汇 聯联 規规 題题 後后 兩两 種种 際际 簡简 維维 廣广 優优 縣县 龍龙 東东 繫系 類类 師师 據据 準准 軟软 盡尽 錄录 藥药 療疗 樣样 過过 點点 覽览 傑杰 製制 紅红 廈厦 監监 識识 獻献 廳厅 遺遗 銀银 務务 統统 讓让 諮咨 勵励 認认 衆众 係系 訊讯 豐丰 絲丝 車车 籌筹 習习 載载 鄉乡 當当 慶庆 衝冲 鐘钟 盤盘 夢梦 靈灵 盃杯 禮礼 這这 莊庄 場场 劃划 億亿 執执 暫暂 頒颁 兒儿 擴扩 課课 將将 價价 覺觉'
const chars=Object.fromEntries(pairs.split(' ').map(pair=>[...pair]))
const pattern=new RegExp('['+Object.keys(chars).join('')+']','g')
export function normalizeNotice(value){
 return String(value??'').normalize('NFKC').replace(/[\u200b\ufeff]/g,'').replace(pattern,ch=>chars[ch])
}
