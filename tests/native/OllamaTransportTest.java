package com.gamefun.shadow;

import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;

public class OllamaTransportTest {
    private static int checks;
    private static void check(boolean ok,String name){if(!ok)throw new AssertionError(name);checks++;}
    private static void rejected(String value)throws Exception{
        try{OllamaTransport.normalizeEndpoint(value);throw new AssertionError("Accepted "+value);}catch(IOException expected){checks++;}
    }
    public static void main(String[] args)throws Exception{
        for(String value:new String[]{"http://127.0.0.1:11434","http://localhost","http://10.0.2.2:11434/","http://192.168.1.10:11434","https://172.16.0.2:443","http://172.31.255.255","http://[::1]:11434"})check(OllamaTransport.normalizeEndpoint(value).startsWith("http"),"local endpoint");
        for(String value:new String[]{"http://8.8.8.8","http://172.32.0.1","http://192.169.1.2","http://10.999.1.1","http://010.0.0.1","http://example.com","file:///tmp/ai","http://127.0.0.1/api/tags","http://127.0.0.1?x=1","http://127.0.0.1#x","http://user:pass@127.0.0.1","http://127.0.0.1:0","http://127.0.0.1:99999"})rejected(value);
        AtomicReference<String> response=new AtomicReference<>("{\"models\":[{\"name\":\"shadow:latest\"}]}");
        AtomicReference<String> received=new AtomicReference<>(""); AtomicInteger code=new AtomicInteger(200), delay=new AtomicInteger(0);
        HttpServer server=HttpServer.create(new InetSocketAddress("127.0.0.1",0),0);
        java.util.concurrent.ExecutorService executor=Executors.newCachedThreadPool();server.setExecutor(executor);
        server.createContext("/api/",exchange->{
            try{
                received.set(exchange.getRequestMethod()+" "+new String(exchange.getRequestBody().readAllBytes(),StandardCharsets.UTF_8));
                if(delay.get()>0)try{Thread.sleep(delay.get());}catch(InterruptedException ignored){}
                exchange.getResponseHeaders().set("Content-Type","application/json");exchange.getResponseHeaders().set("Location","http://example.com/");
                byte[] bytes=response.get().getBytes(StandardCharsets.UTF_8);exchange.sendResponseHeaders(code.get(),bytes.length);exchange.getResponseBody().write(bytes);
            }catch(IOException ignored){}finally{exchange.close();}
        });server.start();String base="http://127.0.0.1:"+server.getAddress().getPort();
        try{
            OllamaTransport.Response tags=new OllamaTransport(base).request("/api/tags",null);
            check(tags.status==200&&tags.body.contains("shadow:latest"),"GET model list");check(received.get().equals("GET "),"GET sends no body");
            response.set("{\"message\":{\"content\":\"meow — 你好\"}}");
            String body="{\"model\":\"shadow:latest\",\"messages\":[{\"role\":\"user\",\"content\":\"hello\\nworld\"}],\"stream\":false}";
            OllamaTransport.Response chat=new OllamaTransport(base).request("/api/chat",body);
            check(received.get().equals("POST "+body),"POST request body preserved");check(chat.body.contains("你好"),"UTF-8 reply preserved");
            code.set(503);response.set("{\"error\":\"not ready\"}");check(new OllamaTransport(base).request("/api/tags",null).status==503,"error response retained");
            code.set(302);try{new OllamaTransport(base).request("/api/tags",null);throw new AssertionError("redirect followed");}catch(IOException e){check(e.getMessage().contains("redirect"),"redirect blocked");}
            code.set(200);response.set("x".repeat(100));try{new OllamaTransport(base,1000,32).request("/api/tags",null);throw new AssertionError("oversized response");}catch(IOException e){check(e.getMessage().contains("limit"),"response bound");}
            OllamaTransport cancelled=new OllamaTransport(base);cancelled.cancel();try{cancelled.request("/api/tags",null);throw new AssertionError("cancel ignored");}catch(IOException e){check(e.getMessage().contains("cancelled"),"cancel before connection");}
            try{new OllamaTransport(base).request("/api/delete",null);throw new AssertionError("unsupported route");}catch(IOException expected){checks++;}
            delay.set(400);try{new OllamaTransport(base,80,1024).request("/api/tags",null);throw new AssertionError("timeout ignored");}catch(IOException expected){checks++;}
            System.out.println("Local Ollama transport: "+checks+" checks passed (local endpoints, real HTTP stub, UTF-8, redirects, limits, cancellation, timeout).");
        }finally{server.stop(0);executor.shutdownNow();}
    }
}
