import { defineStore } from 'pinia'
export const useWsClientStore = defineStore("wsClient", {
    state: () => ({
        wsc: null,
        connected: false,
        onMessageHook: function(msg){}
    }),
    getters: {
        wsclient: (state) => state.wsc,
    },
    actions: {
        async init(){
            this.connected = false
            // Il codice distingue questa finestra dalle pagine web
            const token = await window.electron.getServerToken()
            const ws = new WebSocket('ws://127.0.0.1:28080?client-type=internal&token=' + token);
            ws.onopen = () => {
                this.connected = true
            };
            ws.onmessage = (message) => {
                this.onMessageHook(JSON.parse(message.data))
            };
            ws.onclose = () => {
                this.connected = false
            };
            this.wsc = ws
        },
        send(message){
            this.wsc.send(JSON.stringify(message));
        }
    }
})
