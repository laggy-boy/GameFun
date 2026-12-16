package com.gamefun.shadow;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.Proxy;
import java.net.URI;
import java.net.URL;
import java.nio.charset.StandardCharsets;

/** Only fixed Ollama routes at an explicitly supplied loopback/private IPv4 endpoint. */
final class OllamaTransport {
    static final int MAX_BYTES = 2 * 1024 * 1024;
    private final String endpoint;
    private final int timeout, limit;
    private volatile boolean cancelled;
    private volatile HttpURLConnection connection;
    static final class Response {
        final int status; final String body;
        Response(int status, String body) { this.status=status; this.body=body; }
    }
    OllamaTransport(String endpoint) throws IOException { this(endpoint,120000,MAX_BYTES); }
    OllamaTransport(String endpoint, int timeout, int limit) throws IOException {
        this.endpoint=normalizeEndpoint(endpoint);
        this.timeout=Math.max(1, Math.min(120000, timeout));
        this.limit=Math.max(1, Math.min(MAX_BYTES, limit));
    }
    static String normalizeEndpoint(String value) throws IOException {
        try {
            if(value == null || value.length()>200) throw new IllegalArgumentException();
            URI uri=new URI(value.trim()); String host=uri.getHost();
            if (!("http".equals(uri.getScheme()) || "https".equals(uri.getScheme())) || host==null || uri.getRawUserInfo()!=null || uri.getRawQuery()!=null || uri.getRawFragment()!=null || !(uri.getRawPath()==null || uri.getRawPath().isEmpty() || uri.getRawPath().equals("/"))) throw new IllegalArgumentException();
            boolean local=host.equalsIgnoreCase("localhost") || host.equals("[::1]") || host.equals("::1");
            if(!local && host.matches("[0-9]+\\.[0-9]+\\.[0-9]+\\.[0-9]+")) {
                String[] pieces=host.split("\\."); int[] n=new int[4];
                for(int i=0;i<4;i++){ n[i]=Integer.parseInt(pieces[i]); if(n[i]>255 || !pieces[i].equals(Integer.toString(n[i]))) throw new IllegalArgumentException(); }
                local=n[0]==127 || n[0]==10 || (n[0]==192 && n[1]==168) || (n[0]==172 && n[1]>=16 && n[1]<=31);
            }
            if(!local || uri.getPort()==0 || uri.getPort()>65535) throw new IllegalArgumentException();
            return uri.getScheme()+"://"+host+":"+(uri.getPort()<0?11434:uri.getPort());
        } catch(Exception e) { throw new IOException("Use a local Ollama address, e.g. http://192.168.1.10:11434 (or 127.0.0.1 on this device)."); }
    }
    void cancel() { cancelled=true; HttpURLConnection c=connection; if(c!=null)c.disconnect(); }
    Response request(String route, String body) throws IOException {
        if(!route.equals("/api/tags") && !route.equals("/api/chat")) throw new IOException("Unsupported Ollama route.");
        if(cancelled) throw new IOException("Request cancelled.");
        HttpURLConnection c=(HttpURLConnection)new URL(endpoint+route).openConnection(Proxy.NO_PROXY);
        connection=c;
        try {
            if(cancelled) throw new IOException("Request cancelled.");
            c.setConnectTimeout(Math.min(5000,timeout)); c.setReadTimeout(timeout);
            c.setInstanceFollowRedirects(false); c.setRequestProperty("Accept","application/json");
            c.setRequestProperty("Content-Type","application/json; charset=utf-8");
            long deadline=System.nanoTime()+timeout*1000000L;
            if(body!=null) {
                byte[] bytes=body.getBytes(StandardCharsets.UTF_8);
                if(bytes.length>131072) throw new IOException("Chat context is too large. Clear the conversation.");
                c.setRequestMethod("POST"); c.setDoOutput(true); c.setFixedLengthStreamingMode(bytes.length);
                try(java.io.OutputStream out=c.getOutputStream()){out.write(bytes);}
            }
            int status=c.getResponseCode();
            if(status>=300 && status<400) throw new IOException("Ollama redirected the request. Use its direct local address.");
            InputStream input=status>=400?c.getErrorStream():c.getInputStream();
            if(input==null) return new Response(status, "{}");
            try(InputStream in=input; ByteArrayOutputStream out=new ByteArrayOutputStream()) {
                byte[] buffer=new byte[4096];
                while(true) {
                    if(cancelled || Thread.currentThread().isInterrupted()) throw new IOException("Request cancelled.");
                    long left=(deadline-System.nanoTime())/1000000L;
                    if(left<=0) throw new IOException("Ollama timed out. Try a smaller model.");
                    c.setReadTimeout((int)Math.min(timeout,Math.max(1,left)));
                    int n=in.read(buffer); if(n<0)break;
                    if(out.size()+n>limit) throw new IOException("Ollama response exceeded the 2 MB limit.");
                    out.write(buffer,0,n);
                }
                return new Response(status,new String(out.toByteArray(),StandardCharsets.UTF_8));
            }
        } finally { c.disconnect(); connection=null; }
    }
}
